import { Hono } from 'hono';
import { Env } from '../types';
import { getSupabaseClient } from '../db/supabase';
import { authMiddleware, AuthContext } from '../middleware/auth';

const backupRoute = new Hono<{ Bindings: Env; Variables: AuthContext }>();

backupRoute.use('*', authMiddleware);

// GET /api/backup/export - Export all landlord-scoped records as structured JSON
backupRoute.get('/export', async (c) => {
  try {
    const user = c.get('user');
    const supabase = getSupabaseClient(c.env);

    const { data: properties, error: propErr } = await supabase
      .from('properties')
      .select('*')
      .eq('landlord_id', user.id)
      .order('created_at', { ascending: true });

    if (propErr) {
      return c.json({ success: false, error: propErr.message }, 500);
    }

    const propIds = (properties || []).map((p: any) => p.id);
    let leases: any[] = [];
    let rentRecords: any[] = [];

    if (propIds.length > 0) {
      const { data: leasesData, error: leaseErr } = await supabase
        .from('leases')
        .select('*')
        .in('property_id', propIds)
        .order('created_at', { ascending: true });

      if (leaseErr) {
        return c.json({ success: false, error: leaseErr.message }, 500);
      }
      leases = leasesData || [];

      const leaseIds = leases.map((l: any) => l.id);
      if (leaseIds.length > 0) {
        const { data: rentsData, error: rentErr } = await supabase
          .from('rent_records')
          .select('*')
          .in('lease_id', leaseIds)
          .order('month', { ascending: true });

        if (rentErr) {
          return c.json({ success: false, error: rentErr.message }, 500);
        }
        rentRecords = rentsData || [];
      }
    }

    return c.json({
      success: true,
      data: {
        app: 'LeaseTracker',
        version: 1,
        exportedAt: new Date().toISOString(),
        landlordEmail: user.email || '',
        counts: {
          properties: properties?.length || 0,
          leases: leases.length,
          rent_records: rentRecords.length
        },
        properties: properties || [],
        leases,
        rent_records: rentRecords
      }
    });
  } catch (err: any) {
    return c.json({ success: false, error: err.message || 'Export failed' }, 500);
  }
});

// POST /api/backup/restore - Safely merge-restore backup JSON strictly into this landlord's account
backupRoute.post('/restore', async (c) => {
  try {
    const user = c.get('user');
    const body = await c.req.json();

    if (!body || body.app !== 'LeaseTracker' || !Array.isArray(body.properties) || !Array.isArray(body.leases) || !Array.isArray(body.rent_records)) {
      return c.json(
        { success: false, error: 'Invalid backup file format. Expected a LeaseTracker JSON backup.' },
        400
      );
    }

    const supabase = getSupabaseClient(c.env);

    // Fetch existing IDs owned by OTHER users so we never overwrite foreign rows
    const { data: allProps } = await supabase.from('properties').select('id, landlord_id');
    const foreignPropIds = new Set(
      (allProps || []).filter((p: any) => p.landlord_id && p.landlord_id !== user.id).map((p: any) => p.id)
    );
    const ownedPropIds = new Set(
      (allProps || []).filter((p: any) => p.landlord_id === user.id).map((p: any) => p.id)
    );

    let propertiesRestored = 0;
    let leasesRestored = 0;
    let rentRecordsRestored = 0;
    let skipped = 0;

    // 1. Restore Properties (always force landlord_id = user.id)
    const propPayload: any[] = [];
    for (const p of body.properties) {
      if (!p?.id || !p?.name || !p?.address) {
        skipped++;
        continue;
      }
      if (foreignPropIds.has(p.id)) {
        skipped++;
        continue;
      }
      propPayload.push({
        id: p.id,
        name: String(p.name).trim(),
        address: String(p.address).trim(),
        total_units: Number(p.total_units || 0),
        landlord_id: user.id
      });
      ownedPropIds.add(p.id);
    }

    if (propPayload.length > 0) {
      const { error: propErr } = await supabase
        .from('properties')
        .upsert(propPayload, { onConflict: 'id' });
      if (propErr) {
        return c.json({ success: false, error: `Failed restoring properties: ${propErr.message}` }, 500);
      }
      propertiesRestored = propPayload.length;
    }

    // 2. Restore Leases (only if property_id belongs to this landlord)
    const validLeaseIds = new Set<string>();
    const { data: existingLeases } = await supabase
      .from('leases')
      .select('id, property_id');
    const foreignLeaseIds = new Set(
      (existingLeases || []).filter((l: any) => !ownedPropIds.has(l.property_id)).map((l: any) => l.id)
    );

    const leasePayload: any[] = [];
    for (const l of body.leases) {
      if (!l?.id || !l?.property_id || !ownedPropIds.has(l.property_id) || foreignLeaseIds.has(l.id)) {
        skipped++;
        continue;
      }
      leasePayload.push({
        id: l.id,
        property_id: l.property_id,
        shop_name: String(l.shop_name || '').trim(),
        tenant_name: String(l.tenant_name || '').trim(),
        tenant_email: l.tenant_email ? String(l.tenant_email).trim() : null,
        tenant_mobile: l.tenant_mobile ? String(l.tenant_mobile).trim() : null,
        tenant_address: String(l.tenant_address || '').trim(),
        start_date: l.start_date,
        end_date: l.end_date,
        base_rent_amount: Number(l.base_rent_amount || 0),
        annual_increment_percent: Number(l.annual_increment_percent || 0),
        annual_increment_type: l.annual_increment_type === 'fixed' ? 'fixed' : 'percent',
        annual_increment_amount: Number(l.annual_increment_amount || 0),
        due_day: Number(l.due_day || 5),
        manual_status: l.manual_status || null,
        document_name: l.document_name || null,
        document_url: l.document_url || null,
        documents: Array.isArray(l.documents) ? l.documents : []
      });
      validLeaseIds.add(l.id);
    }

    if (leasePayload.length > 0) {
      let { error: leaseErr } = await supabase
        .from('leases')
        .upsert(leasePayload, { onConflict: 'id' });

      // Fallback if optional columns haven't been migrated yet
      if (leaseErr && (leaseErr.code === '42703' || leaseErr.message.includes('documents') || leaseErr.message.includes('annual_increment_'))) {
        const fallbackPayload = leasePayload.map((row) => {
          const copy = { ...row };
          if (leaseErr!.message.includes('documents')) delete copy.documents;
          if (leaseErr!.message.includes('annual_increment_')) {
            delete copy.annual_increment_type;
            delete copy.annual_increment_amount;
          }
          return copy;
        });
        const retry = await supabase.from('leases').upsert(fallbackPayload, { onConflict: 'id' });
        leaseErr = retry.error;
      }

      if (leaseErr) {
        return c.json({ success: false, error: `Failed restoring leases: ${leaseErr.message}` }, 500);
      }
      leasesRestored = leasePayload.length;
    }

    // 3. Restore Rent Records (only if lease_id belongs to this landlord's leases)
    const { data: myLeasesNow } = await supabase
      .from('leases')
      .select('id')
      .in('property_id', Array.from(ownedPropIds));
    for (const ml of (myLeasesNow || [])) {
      validLeaseIds.add(ml.id);
    }

    const rentPayload: any[] = [];
    for (const r of body.rent_records) {
      if (!r?.id || !r?.lease_id || !validLeaseIds.has(r.lease_id)) {
        skipped++;
        continue;
      }
      rentPayload.push({
        id: r.id,
        lease_id: r.lease_id,
        month: r.month,
        amount: Number(r.amount || 0),
        due_date: r.due_date,
        status: r.status === 'Paid' ? 'Paid' : 'Pending',
        paid_date: r.paid_date || null,
        notes: r.notes || null
      });
    }

    if (rentPayload.length > 0) {
      const { error: rentErr } = await supabase
        .from('rent_records')
        .upsert(rentPayload, { onConflict: 'id' });
      if (rentErr) {
        return c.json({ success: false, error: `Failed restoring rent records: ${rentErr.message}` }, 500);
      }
      rentRecordsRestored = rentPayload.length;
    }

    return c.json({
      success: true,
      message: `Restored ${propertiesRestored} propert${propertiesRestored === 1 ? 'y' : 'ies'}, ${leasesRestored} lease(s), and ${rentRecordsRestored} rent record(s).`,
      data: {
        propertiesRestored,
        leasesRestored,
        rentRecordsRestored,
        skipped
      }
    });
  } catch (err: any) {
    return c.json({ success: false, error: err.message || 'Restore failed' }, 500);
  }
});

export default backupRoute;
