import crypto from 'node:crypto';
import { prisma } from '@toantrung/database';

export interface DurableJobLeaseState {
  jobKey: string;
  ownerId: string;
  acquiredAt: string;
  expiresAt: string;
  status: 'running' | 'completed' | 'failed';
  checkpointNote?: string | null;
}

const LEASE_PREFIX = 'durable_job_lease:';

const globalForJobLeases = globalThis as unknown as {
  __toantrungDurableJobLeaseQueue?: Promise<unknown>;
};

function withLocalLeaseQueue<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForJobLeases.__toantrungDurableJobLeaseQueue ?? Promise.resolve();
  const next = prev.then(fn, fn);
  globalForJobLeases.__toantrungDurableJobLeaseQueue = next.catch(() => undefined);
  return next;
}

export async function acquireDurableJobLease(params: {
  jobKey: string;
  ownerId?: string;
  leaseTtlMs?: number;
  checkpointNote?: string | null;
}): Promise<{
  acquired: boolean;
  ownerId: string;
  existingLease: DurableJobLeaseState | null;
}> {
  const ownerId =
    params.ownerId || `worker-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  const leaseTtlMs = Math.max(5_000, params.leaseTtlMs ?? 60_000);
  const settingKey = `${LEASE_PREFIX}${params.jobKey}`;

  return withLocalLeaseQueue(async () => {
    const nowMs = Date.now();
    const row = await prisma.systemSetting.findUnique({ where: { key: settingKey } });

    if (row?.value) {
      try {
        const parsed = JSON.parse(row.value) as DurableJobLeaseState;
        const expMs = Date.parse(parsed.expiresAt || '');
        if (
          parsed.status === 'running' &&
          Number.isFinite(expMs) &&
          expMs > nowMs &&
          parsed.ownerId !== ownerId
        ) {
          return {
            acquired: false,
            ownerId,
            existingLease: parsed,
          };
        }
      } catch {
        // Recover from corrupt lease JSON
      }
    }

    const nextLease: DurableJobLeaseState = {
      jobKey: params.jobKey,
      ownerId,
      acquiredAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + leaseTtlMs).toISOString(),
      status: 'running',
      checkpointNote: params.checkpointNote ?? null,
    };
    const nextValue = JSON.stringify(nextLease);

    // Atomic Compare-And-Swap (CAS) across processes/containers:
    // - If no row existed, try create() (unique key prevents dual acquisition across instances).
    // - If a row existed (expired or completed/failed), updateMany WHERE value = previous row.value.
    if (!row) {
      try {
        await prisma.systemSetting.create({
          data: { key: settingKey, value: nextValue },
        });
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
        if (code === 'P2002') {
          const winner = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
          let parsedWinner: DurableJobLeaseState | null = null;
          try {
            parsedWinner = winner?.value ? (JSON.parse(winner.value) as DurableJobLeaseState) : null;
          } catch {
            parsedWinner = null;
          }
          return { acquired: false, ownerId, existingLease: parsedWinner };
        }
        throw err;
      }
    } else {
      const updated = await prisma.systemSetting.updateMany({
        where: { key: settingKey, value: row.value },
        data: { value: nextValue },
      });
      if (updated.count === 0) {
        const winner = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
        let parsedWinner: DurableJobLeaseState | null = null;
        try {
          parsedWinner = winner?.value ? (JSON.parse(winner.value) as DurableJobLeaseState) : null;
        } catch {
          parsedWinner = null;
        }
        return { acquired: false, ownerId, existingLease: parsedWinner };
      }
    }

    return {
      acquired: true,
      ownerId,
      existingLease: nextLease,
    };
  });
}

export async function releaseDurableJobLease(params: {
  jobKey: string;
  ownerId: string;
  status: 'completed' | 'failed';
  checkpointNote?: string | null;
}): Promise<void> {
  const settingKey = `${LEASE_PREFIX}${params.jobKey}`;
  await withLocalLeaseQueue(async () => {
    const row = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
    let prev: Partial<DurableJobLeaseState> = {};
    if (row?.value) {
      try {
        prev = JSON.parse(row.value) as Partial<DurableJobLeaseState>;
        if (prev.ownerId && prev.ownerId !== params.ownerId && prev.status === 'running') {
          return;
        }
      } catch {
        // overwrite malformed lease
      }
    }
    const nextState: DurableJobLeaseState = {
      jobKey: params.jobKey,
      ownerId: params.ownerId,
      acquiredAt: prev.acquiredAt || new Date().toISOString(),
      expiresAt: new Date().toISOString(),
      status: params.status,
      checkpointNote: params.checkpointNote ?? null,
    };
    await prisma.systemSetting.upsert({
      where: { key: settingKey },
      update: { value: JSON.stringify(nextState) },
      create: { key: settingKey, value: JSON.stringify(nextState) },
    });
  });
}

export async function getDurableJobLeaseStatus(
  jobKey: string,
): Promise<DurableJobLeaseState | null> {
  const settingKey = `${LEASE_PREFIX}${jobKey}`;
  const row = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as DurableJobLeaseState;
  } catch {
    return null;
  }
}
