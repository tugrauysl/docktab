import express from 'express';
import { authService } from '../services/auth.service.js';
import { UsersDB } from '../db/database.js';

const router = express.Router();

const CLI_RESET_COMMAND = 'docker exec -it docktab npm run reset-password';

// Public: Auth & Setup Wizard status + current token verification
router.get('/status', (req, res) => {
  try {
    const setupRequired = authService.isSetupRequired();
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    const currentUser = !setupRequired && token ? authService.verifyToken(token) : null;

    res.json({
      setupRequired,
      registrationOpen: setupRequired, // Closed permanently once first admin is created
      authRequired: true,
      authenticated: Boolean(currentUser),
      user: currentUser,
      smtpConfigured: authService.isSmtpConfigured(),
      cliResetCommand: CLI_RESET_COMMAND
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public ONLY on first launch (0 users in DB): Create First Admin (Setup Wizard)
router.post('/setup', async (req, res) => {
  try {
    // Strictly block public registration if at least 1 user already exists
    if (!authService.isSetupRequired()) {
      return res.status(403).json({
        error: 'İlk yönetici hesabı zaten oluşturulmuş. Genel kayıt (Registration) kapalıdır.'
      });
    }

    const { username, email, password } = req.body || {};
    const cleanUsername = String(username || '').trim();
    const cleanEmail = String(email || '').trim();

    if (!cleanUsername || cleanUsername.length < 3) {
      return res.status(400).json({
        error: 'Kullanıcı adı en az 3 karakter olmalıdır. (Kullanıcı adı kutusunu görmüyorsanız tarayıcı önbelleğini Ctrl+Shift+R ile yenileyin.)'
      });
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Kullanıcı adı yalnızca harf, rakam ve (._-) içerebilir.' });
    }
    if (cleanEmail && !cleanEmail.includes('@')) {
      return res.status(400).json({ error: 'Lütfen geçerli bir e-posta adresi girin.' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'Şifre en az 4 karakter olmalıdır.' });
    }

    const passwordHash = await authService.hashPassword(password);
    const created = UsersDB.create({
      username: cleanUsername,
      email: cleanEmail,
      passwordHash,
      role: 'owner'
    });
    UsersDB.touchLastLogin(created.id);

    const safeUser = {
      id: created.id,
      username: created.username,
      email: created.email || '',
      role: created.role
    };
    const token = authService.generateToken(safeUser);

    res.json({
      success: true,
      token,
      user: safeUser,
      message: 'İlk yönetici hesabı oluşturuldu ve genel kayıt kapatıldı!'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public: Login with username/email + password
router.post('/login', async (req, res) => {
  try {
    if (authService.isSetupRequired()) {
      return res.status(400).json({
        error: 'Henüz sistemde yönetici bulunmuyor. Lütfen ilk kurulum ekranını tamamlayın.',
        setupRequired: true
      });
    }

    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Kullanıcı adı ve şifre gereklidir.' });
    }

    const dbUser = UsersDB.findByUsername(username);
    if (!dbUser) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
    }

    const valid = await authService.verifyPassword(password, dbUser.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
    }

    UsersDB.touchLastLogin(dbUser.id);

    const safeUser = {
      id: dbUser.id,
      username: dbUser.username,
      email: dbUser.email || '',
      role: dbUser.role || 'admin'
    };
    const token = authService.generateToken(safeUser);

    res.json({ success: true, token, user: safeUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Authenticated: Change own password
router.post('/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Mevcut şifre ve yeni şifre gereklidir.' });
    }
    if (String(newPassword).length < 4) {
      return res.status(400).json({ error: 'Yeni şifre en az 4 karakter olmalıdır.' });
    }

    const dbUser = UsersDB.findById(req.user.id);
    if (!dbUser) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    }

    const valid = await authService.verifyPassword(currentPassword, dbUser.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Mevcut şifreniz yanlış.' });
    }

    const newHash = await authService.hashPassword(newPassword);
    UsersDB.updatePasswordById(dbUser.id, newHash);

    res.json({ success: true, message: 'Şifreniz başarıyla güncellendi!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner Only: List all users
router.get('/users', authService.requireOwner(), (req, res) => {
  try {
    const users = UsersDB.listAll();
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner Only: Create a new user from inside the panel
router.post('/users', authService.requireOwner(), async (req, res) => {
  try {
    const { username, email, password, role } = req.body || {};
    const cleanUsername = String(username || '').trim();

    if (!cleanUsername || cleanUsername.length < 3) {
      return res.status(400).json({ error: 'Kullanıcı adı en az 3 karakter olmalıdır.' });
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Kullanıcı adı yalnızca harf, rakam ve (._-) içerebilir.' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'Şifre en az 4 karakter olmalıdır.' });
    }

    const existing = UsersDB.findByUsername(cleanUsername);
    if (existing) {
      return res.status(409).json({ error: `"${cleanUsername}" kullanıcı adı zaten kayıtlı.` });
    }

    const passwordHash = await authService.hashPassword(password);
    const created = UsersDB.create({
      username: cleanUsername,
      email: email || '',
      passwordHash,
      role: role === 'viewer' ? 'viewer' : 'admin'
    });

    res.json({
      success: true,
      user: {
        id: created.id,
        username: created.username,
        email: created.email,
        role: created.role,
        created_at: created.created_at
      },
      message: `"${created.username}" kullanıcısı başarıyla eklendi!`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner Only: Update user role or reset another user's password
router.put('/users/:id', authService.requireOwner(), async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const targetUser = UsersDB.findById(targetId);
    if (!targetUser) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    }

    const { role, newPassword } = req.body || {};

    if (role && role !== targetUser.role) {
      if (targetUser.role === 'owner') {
        return res.status(403).json({ error: 'Kurucu (Owner) hesabının rolü değiştirilemez.' });
      }
      if (role === 'owner') {
        return res.status(403).json({ error: 'Panel üzerinden ek Kurucu (Owner) hesabı atanamaz.' });
      }
      UsersDB.updateRole(targetId, role);
    }

    if (newPassword) {
      if (String(newPassword).length < 4) {
        return res.status(400).json({ error: 'Yeni şifre en az 4 karakter olmalıdır.' });
      }
      const hash = await authService.hashPassword(newPassword);
      UsersDB.updatePasswordById(targetId, hash);
    }

    res.json({ success: true, message: `"${targetUser.username}" kullanıcı bilgileri güncellendi.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner Only: Delete a user
router.delete('/users/:id', authService.requireOwner(), (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ error: 'Kendi aktif hesabınızı silemezsiniz.' });
    }

    const targetUser = UsersDB.findById(targetId);
    if (!targetUser) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    }

    if (targetUser.role === 'owner') {
      return res.status(403).json({ error: 'Kurucu (Owner) hesabı silinemez.' });
    }

    UsersDB.deleteById(targetId);
    res.json({ success: true, message: `"${targetUser.username}" kullanıcısı silindi.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
