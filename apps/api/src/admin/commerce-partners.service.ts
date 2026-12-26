import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { rows, toApi } from '../purchases/sql.js';
import { visiblePhone } from './phone-visibility.js';
import type { StaffMember } from './staff-auth.service.js';
import { journalStaff } from './staff-journal.js';
import { PAGE } from './commerce-sql.js';

/** Zones de retrait et boutiques : création, activation, commission, vendeurs. */
@Injectable()
export class CommercePartnersService {
  constructor(private readonly db: Db) {}

  async zones() {
    return toApi(
      await rows(
        this.db,
        `SELECT z.id, z.city, z.commune, z.is_active,
                (SELECT count(*) FROM merchants m WHERE m.zone_id = z.id)::int AS merchants,
                (SELECT count(*) FROM offers o JOIN merchants m ON m.id = o.merchant_id
                   WHERE m.zone_id = z.id AND o.status = 'open')::int AS open_offers
         FROM pickup_zones z ORDER BY z.city, z.commune`,
      ),
    );
  }

  async createZone(staff: StaffMember, city: string, commune: string) {
    return this.db
      .transaction({ type: 'staff', id: staff.id }, async (q) => {
        const [z] = await rows<{ id: string }>(q, `INSERT INTO pickup_zones (city, commune) VALUES ($1, $2) RETURNING id`, [
          city.trim(),
          commune.trim(),
        ]);
        return { id: z.id };
      })
      .catch((e: { code?: string }) => {
        if (e.code === '23505') throw new ConflictException('Cette zone existe déjà.');
        throw e;
      });
  }

  async setZoneActive(staff: StaffMember, id: string, active: boolean) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(`UPDATE pickup_zones SET is_active = $2 WHERE id = $1`, [id, active]);
      if (r.rowCount !== 1) throw new NotFoundException('Zone introuvable.');
      return { ok: true };
    });
  }

  async merchants(q: string, status: string, page: number) {
    return toApi(
      await rows(
        this.db,
        `SELECT m.id, m.name, m.address, m.status, m.commission_bps, m.created_at, z.city, z.commune,
                (SELECT count(*) FROM offers o WHERE o.merchant_id = m.id AND o.status = 'open')::int AS open_offers,
                (SELECT count(*) FROM merchant_members mm WHERE mm.merchant_id = m.id AND mm.removed_at IS NULL)::int AS members,
                (SELECT max(p.picked_up_at) FROM pickups p WHERE p.merchant_id = m.id) AS last_pickup_at
         FROM merchants m JOIN pickup_zones z ON z.id = m.zone_id
         WHERE ($1 = '' OR m.name ILIKE '%' || $1 || '%' OR m.address ILIKE '%' || $1 || '%')
           AND ($2 = '' OR m.status::text = $2)
         ORDER BY m.created_at DESC LIMIT ${PAGE} OFFSET $3`,
        [q, status, (page - 1) * PAGE],
      ),
    );
  }

  async createMerchant(
    staff: StaffMember,
    input: { name: string; zoneId: string; address: string; phone: string; commissionBps: number },
  ) {
    return this.db
      .transaction({ type: 'staff', id: staff.id }, async (q) => {
        const [m] = await rows<{ id: string }>(
          q,
          `INSERT INTO merchants (name, zone_id, address, phone, commission_bps)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [input.name.trim(), input.zoneId, input.address.trim(), input.phone, input.commissionBps],
        );
        return { id: m.id };
      })
      .catch((e: { code?: string }) => {
        if (e.code === '23503') throw new BadRequestException('Zone inconnue.');
        throw e;
      });
  }

  async merchant(staff: StaffMember, id: string) {
    const [m] = await rows(
      this.db,
      `SELECT m.id, m.name, m.address, m.phone, m.status, m.commission_bps, m.created_at, z.id AS zone_id, z.city, z.commune
       FROM merchants m JOIN pickup_zones z ON z.id = m.zone_id WHERE m.id = $1`,
      [id],
    );
    if (!m) throw new NotFoundException('Boutique introuvable.');
    const members = await rows(
      this.db,
      `SELECT mm.id, mm.role, mm.created_at, mm.removed_at, u.full_name, u.phone
       FROM merchant_members mm JOIN users u ON u.id = mm.user_id
       WHERE mm.merchant_id = $1 ORDER BY mm.removed_at NULLS FIRST, mm.created_at`,
      [id],
    );
    const offers = await rows(
      this.db,
      `SELECT o.id, o.title, o.unit_label, o.status, o.currency, o.ends_at, p.confirmed_units, p.threshold_units
       FROM offers o JOIN offer_progress p ON p.offer_id = o.id
       WHERE o.merchant_id = $1 ORDER BY o.created_at DESC LIMIT 30`,
      [id],
    );
    const invoices = await rows(
      this.db,
      `SELECT id, period::text AS period, currency, orders_count, base_minor, commission_bps, commission_minor, status
       FROM merchant_invoices WHERE merchant_id = $1 ORDER BY period DESC, currency`,
      [id],
    );
    return toApi({
      ...m,
      members: members.map((x) => ({ ...x, phone: visiblePhone(staff, x.phone) })),
      offers,
      invoices,
    });
  }

  async setMerchantStatus(staff: StaffMember, id: string, status: 'pending' | 'active' | 'suspended', reason: string) {
    if (status === 'suspended' && reason.trim().length < 3) throw new BadRequestException('Indiquez le motif.');
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(`UPDATE merchants SET status = $2 WHERE id = $1 AND status <> $2`, [id, status]);
      if (r.rowCount !== 1) throw new ConflictException('Boutique introuvable ou déjà dans cet état.');
      await journalStaff(q, staff, `staff.merchant_${status}`, { merchant_id: id, reason: reason.trim() });
      return { ok: true };
    });
  }

  async setCommission(staff: StaffMember, id: string, bps: number) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(`UPDATE merchants SET commission_bps = $2 WHERE id = $1`, [id, bps]);
      if (r.rowCount !== 1) throw new NotFoundException('Boutique introuvable.');
      await journalStaff(q, staff, 'staff.merchant_commission', { merchant_id: id, commission_bps: bps });
      return { ok: true };
    });
  }

  async addMember(staff: StaffMember, merchantId: string, phone: string, role: 'owner' | 'staff') {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const [u] = await rows<{ id: string }>(q, `SELECT id FROM users WHERE phone = $1`, [phone]);
      if (!u) throw new NotFoundException("Aucun membre n'a ce numéro : la personne doit d'abord s'inscrire dans l'app.");
      await q.query(
        `INSERT INTO merchant_members (merchant_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (merchant_id, user_id) DO UPDATE SET removed_at = NULL, role = EXCLUDED.role`,
        [merchantId, u.id, role],
      );
      return { ok: true };
    });
  }

  async removeMember(staff: StaffMember, merchantId: string, memberId: string) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const [left] = await rows<{ n: number }>(
        q,
        `SELECT count(*)::int AS n FROM merchant_members WHERE merchant_id = $1 AND removed_at IS NULL AND id <> $2`,
        [merchantId, memberId],
      );
      if (left.n < 1) throw new ConflictException('Une boutique garde au moins une personne autorisée.');
      const r = await q.query(
        `UPDATE merchant_members SET removed_at = now() WHERE id = $1 AND merchant_id = $2 AND removed_at IS NULL`,
        [memberId, merchantId],
      );
      if (r.rowCount !== 1) throw new NotFoundException('Employé introuvable.');
      return { ok: true };
    });
  }
}
