import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { SettingsDB, UsersDB } from '../db/database.js';

class AuthService {
  isSetupRequired() {
    return UsersDB.count() === 0;
  }

  isSmtpConfigured() {
    const host = (SettingsDB.get('smtp_host') || '').trim();
    const user = (SettingsDB.get('smtp_user') || '').trim();
    const pass = (SettingsDB.get('smtp_pass') || '').trim();
    return Boolean(host && user && pass);
  }

  async hashPassword(plainPassword) {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(String(plainPassword), salt);
  }

  async verifyPassword(plainPassword, passwordHash) {
    if (!plainPassword || !passwordHash) return false;
    return bcrypt.compare(String(plainPassword), passwordHash);
  }

  generateToken(user) {
    const secret = SettingsDB.get('jwt_secret') || 'docktab-default-secret';
    return jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role || 'admin'
      },
      secret,
      { expiresIn: '7d' }
    );
  }

  verifyToken(token) {
    try {
      if (!token) return null;
      const secret = SettingsDB.get('jwt_secret') || 'docktab-default-secret';
      const decoded = jwt.verify(token, secret);
      if (!decoded?.id) return null;

      // Ensure user still exists in SQLite (revokes deleted users immediately)
      const dbUser = UsersDB.findById(decoded.id);
      if (!dbUser) return null;

      return {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email || '',
        role: dbUser.role || 'admin'
      };
    } catch {
      return null;
    }
  }

  middleware() {
    return (req, res, next) => {
      const cleanPath = req.path || '';
      const publicPaths = ['/auth/status', '/auth/login', '/auth/setup', '/health'];
      if (publicPaths.includes(cleanPath)) {
        return next();
      }

      // If no user exists yet, block API access until Initial Setup Wizard completes
      if (this.isSetupRequired()) {
        return res.status(401).json({
          error: 'İlk yönetici kurulumu tamamlanmalıdır.',
          setupRequired: true
        });
      }

      const authHeader = req.headers['authorization'];
      const token = authHeader && authHeader.split(' ')[1];

      if (!token) {
        return res.status(401).json({ error: 'Oturum açmanız gerekiyor.', authRequired: true });
      }

      const verifiedUser = this.verifyToken(token);
      if (!verifiedUser) {
        return res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum.', authRequired: true });
      }

      req.user = verifiedUser;
      next();
    };
  }

  requireOwner() {
    return (req, res, next) => {
      if (!req.user || req.user.role !== 'owner') {
        return res.status(403).json({
          error: 'Bu işlem yalnızca Kurucu Yönetici (Owner) hesabı tarafından yapılabilir.'
        });
      }
      next();
    };
  }

  requireAdmin() {
    return (req, res, next) => {
      if (!req.user || (req.user.role !== 'owner' && req.user.role !== 'admin')) {
        return res.status(403).json({
          error: 'Bu işlem yalnızca Kurucu (Owner) veya Yönetici (Admin) yetkisine sahip kullanıcılar tarafından yapılabilir.'
        });
      }
      next();
    };
  }
}

export const authService = new AuthService();
export default authService;
