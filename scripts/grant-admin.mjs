import { grantAdmin } from '../server/adminAccounts.js';
import { createDatabase } from '../server/db.js';

const args = process.argv.slice(2);
const [username] = args;

if (args.length !== 1 || !/^[A-Za-z0-9_]{3,24}$/.test(username)) {
  console.error('Usage: npm run admin:grant -- <username>');
  process.exitCode = 1;
} else {
  let database;
  try {
    database = createDatabase();
    const result = await grantAdmin(database, username);
    if (result === 'granted') {
      console.log(`Granted MangaVerse admin access to ${username}.`);
    } else if (result === 'already-admin') {
      console.log(`${username} is already a MangaVerse admin.`);
    } else {
      console.error(`No MangaVerse account found for ${username}. Register that account first.`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('Could not grant admin access. Check the configured MangaVerse database.', error.code ?? error.message);
    process.exitCode = 1;
  } finally {
    await database?.end();
  }
}
