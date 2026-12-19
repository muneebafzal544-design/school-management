/**
 * Change the platform super-admin password. The password is typed at a hidden
 * prompt, so it never appears in shell history.
 *
 * Usage (from backend/): node src/db/set_superadmin_password.js
 */
require('dotenv').config({ quiet: true });
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    process.stdout.write(question);
    rl._writeToOutput = () => {}; // don't echo what is typed
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const password = await askHidden('New super-admin password: ');
  if (password.length < 10 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Use at least 10 characters with one capital letter and one number.');
  }
  if (password !== await askHidden('Type it again: ')) throw new Error('The two passwords do not match.');

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      "UPDATE public.super_admins SET password = $1 WHERE username = 'superadmin'",
      [await bcrypt.hash(password, 10)]
    );
    if (!rowCount) throw new Error('No "superadmin" account found.');
    console.log('Password changed. Sign in with the new password.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Not changed:', err.message);
  process.exit(1);
});
