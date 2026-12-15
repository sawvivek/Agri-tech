import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import {
  ALLOWED_LANGUAGES,
  ALLOWED_THEMES,
  validateEmailIdentifier,
  validateEnum,
  validateMobileIdentifier,
  requireNonEmptyString
} from '../utils/validation.js';
import { recordAuditEvent } from './auditService.js';

/**
 * AuthChallengeAdapter defines the explicit boundary between local Demo Mode
 * (direct credential verification without OTP/SMS/email) and future production
 * phone/email OTP channels. Replacing the adapter does not touch farm data or UI.
 */
export class DemoAuthChallengeAdapter {
  constructor() {
    this.mode = 'demo_bypass';
  }

  async verifyLoginChallenge({ user, password }) {
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid credentials. Check your identifier and password.');
    }
    return { verified: true, channel: 'demo_password', otpBypassed: true };
  }
}

export class StandardPasswordChallengeAdapter {
  constructor() {
    this.mode = 'password_standard';
  }

  async verifyLoginChallenge({ user, password }) {
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid credentials. Check your identifier and password.');
    }
    return { verified: true, channel: 'password', otpBypassed: false };
  }
}

export function createAuthChallengeAdapter(demoMode) {
  return demoMode ? new DemoAuthChallengeAdapter() : new StandardPasswordChallengeAdapter();
}

export function sanitizeUserForClient(row, identifiers = []) {
  return {
    id: row.id,
    uuid: row.uuid,
    displayName: row.display_name,
    preferredLanguage: row.preferred_language,
    role: row.role,
    isDemo: Boolean(row.is_demo),
    demoVariant: row.demo_variant || null,
    onboardingStep: Number(row.onboarding_step || 1),
    onboardingCompleted: Boolean(row.onboarding_completed),
    uiThemePreference: row.ui_theme_preference || 'day',
    uiContrastLevel: Number(row.ui_contrast_level || 100),
    identifiers: identifiers.map((idRow) => ({
      type: idRow.identifier_type,
      value: idRow.identifier_value,
      isPrimary: Boolean(idRow.is_primary),
      isDemoOnly: Boolean(idRow.is_demo_only)
    }))
  };
}

export async function loginWithIdentifier(db, { identifierType, identifier, password, demoMode }) {
  const type = identifierType === 'mobile' ? 'mobile' : 'email';
  const normalizedValue = type === 'email'
    ? validateEmailIdentifier(identifier)
    : validateMobileIdentifier(identifier);
  const rawPassword = requireNonEmptyString(password, 'password', 200);

  const rows = await db.query(
    `SELECT u.*, fp.onboarding_step, fp.onboarding_completed, fp.ui_theme_preference, fp.ui_contrast_level
     FROM user_auth_identifiers uai
     INNER JOIN users u ON u.id = uai.user_id
     LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
     WHERE uai.identifier_type = ? AND uai.identifier_value = ?
     LIMIT 1`,
    [type, normalizedValue]
  );

  if (!rows.length) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Account not found for that email/mobile identifier.');
  }

  const user = rows[0];
  if (user.is_demo && !demoMode) {
    throw new AppError(403, 'DEMO_DISABLED', 'Demo login is disabled when DEMO_MODE is false.');
  }

  const adapter = createAuthChallengeAdapter(Boolean(user.is_demo && demoMode));
  const challengeResult = await adapter.verifyLoginChallenge({ user, password: rawPassword });

  const identifiers = await db.query(
    'SELECT identifier_type, identifier_value, is_primary, is_demo_only FROM user_auth_identifiers WHERE user_id = ?',
    [user.id]
  );

  await recordAuditEvent(db, {
    userId: user.id,
    actorUserId: user.id,
    entityType: 'session',
    entityId: user.id,
    action: 'login',
    summary: `Signed in via ${type} (${challengeResult.channel})`,
    dataOrigin: user.is_demo ? 'demo_synthetic' : 'farmer_reported'
  });

  return {
    user: sanitizeUserForClient(user, identifiers),
    authMode: challengeResult
  };
}

export async function registerFarmerAccount(db, { displayName, mobile, email = null, password, preferredLanguage = 'mr' }) {
  const cleanName = requireNonEmptyString(displayName, 'displayName', 160);
  const cleanMobile = validateMobileIdentifier(mobile);
  const cleanEmail = email ? validateEmailIdentifier(email) : null;
  const rawPassword = requireNonEmptyString(password, 'password', 200);
  if (rawPassword.length < 8) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters.');
  }
  const lang = validateEnum(preferredLanguage, ALLOWED_LANGUAGES, 'preferredLanguage');
  const passwordHash = await bcrypt.hash(rawPassword, 10);
  const userUuid = crypto.randomUUID();

  return db.withTransaction(async (txDb) => {
    const existingMobile = await txDb.query(
      'SELECT id FROM user_auth_identifiers WHERE identifier_type = ? AND identifier_value = ?',
      ['mobile', cleanMobile]
    );
    if (existingMobile.length) {
      throw new AppError(409, 'DUPLICATE_IDENTIFIER', 'This mobile number is already registered.');
    }
    if (cleanEmail) {
      const existingEmail = await txDb.query(
        'SELECT id FROM user_auth_identifiers WHERE identifier_type = ? AND identifier_value = ?',
        ['email', cleanEmail]
      );
      if (existingEmail.length) {
        throw new AppError(409, 'DUPLICATE_IDENTIFIER', 'This email address is already registered.');
      }
    }

    const insertUser = await txDb.query(
      `INSERT INTO users (uuid, display_name, preferred_language, role, password_hash, is_demo)
       VALUES (?, ?, ?, 'farmer', ?, 0)`,
      [userUuid, cleanName, lang, passwordHash]
    );
    const userId = insertUser.insertId;

    await txDb.query(
      `INSERT INTO user_auth_identifiers (user_id, identifier_type, identifier_value, is_primary, is_demo_only)
       VALUES (?, 'mobile', ?, 1, 0)`,
      [userId, cleanMobile]
    );

    if (cleanEmail) {
      await txDb.query(
        `INSERT INTO user_auth_identifiers (user_id, identifier_type, identifier_value, is_primary, is_demo_only)
         VALUES (?, 'email', ?, 0, 0)`,
        [userId, cleanEmail]
      );
    }

    await txDb.query(
      `INSERT INTO farmer_profiles (user_id, primary_language, onboarding_step, onboarding_completed, data_origin)
       VALUES (?, ?, 1, 0, 'farmer_reported')`,
      [userId, lang]
    );

    await txDb.query('INSERT INTO notification_preferences (user_id) VALUES (?)', [userId]);

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'user',
      entityId: userId,
      action: 'register',
      summary: 'Created new farmer account (email optional)',
      dataOrigin: 'farmer_reported'
    });

    const userRows = await txDb.query(
      `SELECT u.*, fp.onboarding_step, fp.onboarding_completed, fp.ui_theme_preference, fp.ui_contrast_level
       FROM users u LEFT JOIN farmer_profiles fp ON fp.user_id = u.id WHERE u.id = ?`,
      [userId]
    );
    const identifiers = await txDb.query(
      'SELECT identifier_type, identifier_value, is_primary, is_demo_only FROM user_auth_identifiers WHERE user_id = ?',
      [userId]
    );
    return sanitizeUserForClient(userRows[0], identifiers);
  });
}

export async function getUserSessionDetails(db, userId) {
  const rows = await db.query(
    `SELECT u.*, fp.onboarding_step, fp.onboarding_completed, fp.ui_theme_preference, fp.ui_contrast_level
     FROM users u
     LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );
  if (!rows.length) return null;
  const identifiers = await db.query(
    'SELECT identifier_type, identifier_value, is_primary, is_demo_only FROM user_auth_identifiers WHERE user_id = ?',
    [userId]
  );
  return sanitizeUserForClient(rows[0], identifiers);
}

export async function updateUserUiPreferences(db, userId, { preferredLanguage, uiThemePreference, uiContrastLevel }) {
  if (preferredLanguage !== undefined) {
    validateEnum(preferredLanguage, ALLOWED_LANGUAGES, 'preferredLanguage');
    await db.query('UPDATE users SET preferred_language = ? WHERE id = ?', [preferredLanguage, userId]);
    await db.query('UPDATE farmer_profiles SET primary_language = ? WHERE user_id = ?', [preferredLanguage, userId]);
  }
  if (uiThemePreference !== undefined) {
    validateEnum(uiThemePreference, ALLOWED_THEMES, 'uiThemePreference');
    await db.query('UPDATE farmer_profiles SET ui_theme_preference = ? WHERE user_id = ?', [uiThemePreference, userId]);
  }
  if (uiContrastLevel !== undefined) {
    const level = Number(uiContrastLevel);
    if (!Number.isInteger(level) || level < 80 || level > 140) {
      throw new AppError(400, 'VALIDATION_ERROR', 'uiContrastLevel must be an integer between 80 and 140.');
    }
    await db.query('UPDATE farmer_profiles SET ui_contrast_level = ? WHERE user_id = ?', [level, userId]);
  }
  return getUserSessionDetails(db, userId);
}
