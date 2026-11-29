import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('core census scheduling, archive replay and end-of-window controls', () => {
  const suite = fileURLToPath(new URL('./nextest_census_test.py', import.meta.url));
  execFileSync('python3', ['-I', '-B', suite], { stdio: 'pipe' });
});
