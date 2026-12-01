import { lockXact, type Database } from '../../db';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export function lockPair(
  tx: Transaction,
  first: string,
  second: string,
): Promise<void> {
  const [low, high] = [first, second].sort();
  return lockXact(tx, `social:${String(low)}:${String(high)}`);
}
