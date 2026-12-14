import { nowTs } from '@/lib/util';

export async function logActivity(run, user, ip, action, modelType, modelId, description) {
  const ts = nowTs();
  await run(
    `INSERT INTO activity_logs (user_id, user_name, user_type, ip_address, action, model_type, model_id, description, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
    [user?.id ?? null, user?.name ?? null, user?.type ?? null, ip ?? null, action, modelType ?? null, modelId ?? null, description ?? null, ts]
  );
}
