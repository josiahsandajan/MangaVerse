export async function grantAdmin(database, username) {
  if (typeof username !== 'string' || !/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    return 'invalid';
  }

  const [result] = await database.execute(
    "UPDATE users SET role = 'admin' WHERE username = ? AND role = 'reader'", [username]
  );
  if (result.affectedRows > 0) return 'granted';

  const [[account]] = await database.execute("SELECT id FROM users WHERE username = ? AND role = 'admin'", [username]);
  return account ? 'already-admin' : 'missing';
}
