#!/usr/bin/env node
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { initDatabase, UsersDB } from '../db/database.js';

function askQuestion(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function askPassword(promptText) {
  if (!process.stdin.isTTY) {
    return askQuestion(promptText);
  }

  return new Promise((resolve) => {
    process.stdout.write(promptText);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let password = '';
    const onData = (ch) => {
      const char = String(ch);
      if (char === '\n' || char === '\r' || char === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(password);
      } else if (char === '\u0003') {
        // Ctrl+C
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\nİşlem iptal edildi.\n');
        process.exit(130);
      } else if (char === '\u007f' || char === '\b') {
        // Backspace
        if (password.length > 0) {
          password = password.slice(0, -1);
          process.stdout.write('\b \b');
        }
      } else {
        password += char;
        process.stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}

async function main() {
  initDatabase();

  console.log('\n================================================');
  console.log(' DockTab - CLI Password Reset & Recovery Tool');
  console.log('================================================\n');

  const args = process.argv.slice(2).filter((a) => a !== '--');
  const users = UsersDB.listAll();

  // Non-interactive CLI arguments mode: npm run reset-password -- <username> <newPassword>
  if (args.length >= 2) {
    const targetUsername = args[0].trim();
    const rawPassword = args[1];

    if (rawPassword.length < 4) {
      console.error('[ERROR] Password must be at least 4 characters.');
      process.exit(1);
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(rawPassword, salt);

    const existing = UsersDB.findByUsername(targetUsername);
    if (existing) {
      UsersDB.updatePasswordById(existing.id, hash);
      console.log(`[OK] Password for "${existing.username}" updated with bcrypt.\n`);
    } else if (users.length === 0) {
      UsersDB.create({ username: targetUsername, email: '', passwordHash: hash, role: 'admin' });
      console.log(`[OK] Initial admin account ("${targetUsername}") created.\n`);
    } else {
      console.error(`[ERROR] No registered user found with username "${targetUsername}".`);
      console.log('Existing users:', users.map((u) => u.username).join(', '));
      process.exit(1);
    }
    process.exit(0);
  }

  // Interactive CLI Wizard
  if (users.length === 0) {
    console.log('[INFO] No registered users found in database.');
    console.log('       A new Administrator (Admin) account will be created.\n');

    const rawUsername = (await askQuestion('Username [admin]: ')).trim() || 'admin';
    const pwd1 = await askPassword('New Password (min 4 chars): ');
    if (!pwd1 || pwd1.length < 4) {
      console.error('\n[ERROR] Password must be at least 4 characters.');
      process.exit(1);
    }
    const pwd2 = await askPassword('Confirm New Password: ');
    if (pwd1 !== pwd2) {
      console.error('\n[ERROR] Entered passwords do not match.');
      process.exit(1);
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(pwd1, salt);
    UsersDB.create({ username: rawUsername, email: '', passwordHash: hash, role: 'admin' });

    console.log(`\n[OK] Admin account "${rawUsername}" created and password saved with bcrypt.\n`);
    process.exit(0);
  }

  console.log('Registered Users:');
  users.forEach((u, idx) => {
    console.log(`  ${idx + 1}) ${u.username}  [${u.role.toUpperCase()}]${u.email ? ` (${u.email})` : ''}`);
  });
  console.log('');

  const defaultUser = users[0];
  const selection = (
    await askQuestion(`User to reset password (number or username) [${defaultUser.username}]: `)
  ).trim();

  let targetUser = defaultUser;
  if (selection) {
    const asNum = Number(selection);
    if (!Number.isNaN(asNum) && asNum >= 1 && asNum <= users.length) {
      targetUser = users[asNum - 1];
    } else {
      const byName = users.find((u) => u.username.toLowerCase() === selection.toLowerCase());
      if (!byName) {
        console.error(`\n[ERROR] No matching user found for "${selection}".`);
        process.exit(1);
      }
      targetUser = byName;
    }
  }

  console.log(`\n[TARGET] User: ${targetUser.username} (${targetUser.role})`);
  const newPass = await askPassword('New Password (min 4 chars): ');
  if (!newPass || newPass.length < 4) {
    console.error('\n[ERROR] Password must be at least 4 characters.');
    process.exit(1);
  }

  const confirmPass = await askPassword('Confirm New Password: ');
  if (newPass !== confirmPass) {
    console.error('\n[ERROR] Passwords do not match.');
    process.exit(1);
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(newPass, salt);
  UsersDB.updatePasswordById(targetUser.id, passwordHash);

  console.log(`\n[OK] Password for "${targetUser.username}" securely updated with bcrypt.`);
  console.log('     You can now sign in to DockTab with your new password.\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n[ERROR] Unexpected error:', err.message);
  process.exit(1);
});

