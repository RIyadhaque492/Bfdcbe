import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import { dashboard } from '@/lib/accounting';
import { currentFY } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { query }) => withDb(async (run) => json(await dashboard(run, query.fy || currentFY()))));
