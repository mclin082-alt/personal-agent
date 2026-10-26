// Feed a synthetic account through stdin; never pass passwords as arguments.
let input = '';
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', async () => {
  try {
    const account = JSON.parse(input);
    if (!/^c01-qa-\d+@example\.test$/.test(account.email)) process.exit(2);
    const mongoose = require('mongoose');
    require('@librechat/data-schemas').createModels(mongoose);
    await require('./config/connect')();
    const db = require('./api/models');
    // The founder must have bootstrapped the real deployment first.
    if (await db.countUsers() < 1) process.exit(3);
    if (await db.findUser({ email: account.email })) process.exit(4);
    const { registerUser } = require('./api/server/services/AuthService');
    const result = await registerUser({ ...account, confirm_password: account.password }, { emailVerified: true });
    if (result.status !== 200 || result.userCreated !== true) process.exit(5);
    const created = await db.findUser({ email: account.email });
    if (created.role !== 'USER') process.exit(6);
    process.stdout.write('C01_SEED=' + JSON.stringify({ seeded: true, regularUser: true }) + '\n');
    process.exit(0);
  } catch {
    process.stdout.write('C01_SEED=' + JSON.stringify({ seeded: false }) + '\n');
    process.exit(1);
  }
});
