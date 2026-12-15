import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { createNotificationIfUnique } from '../services/notificationService.js';
import { recordAuditEvent } from '../services/auditService.js';

export const DEMO_ACCOUNTS = {
  filled: {
    uuid: '11111111-1111-4111-8111-111111111101',
    displayName: 'Ganesh Patil',
    email: 'latur.filled@demo.test',
    mobile: '0000000001',
    password: 'Demo-Filled@2027!',
    preferredLanguage: 'mr',
    demoVariant: 'filled',
    onboardingCompleted: 1,
    onboardingStep: 10,
    state: 'Maharashtra',
    district: 'Latur',
    taluka: 'Udgir',
    village: 'Demo Village',
    approxCultivatedAcres: 10.0,
    primaryObjective: 'balance_risk_return',
    dataOrigin: 'demo_synthetic'
  },
  blank: {
    uuid: '11111111-1111-4111-8111-111111111102',
    displayName: 'Blank Farmer',
    email: 'farmer.blank@demo.test',
    mobile: '0000000002',
    password: 'Demo-Blank@2027!',
    preferredLanguage: 'mr',
    demoVariant: 'blank',
    onboardingCompleted: 0,
    onboardingStep: 1,
    state: 'Maharashtra',
    district: null,
    taluka: null,
    village: null,
    approxCultivatedAcres: null,
    primaryObjective: null,
    dataOrigin: 'farmer_reported'
  }
};

export async function ensureDemoUserAccount(db, accountSpec) {
  const existingUsers = await db.query(
    'SELECT id FROM users WHERE demo_variant = ? AND is_demo = 1 LIMIT 1',
    [accountSpec.demoVariant]
  );

  let userId;
  let created = false;

  if (existingUsers.length) {
    userId = existingUsers[0].id;
  } else {
    const passwordHash = await bcrypt.hash(accountSpec.password, 10);
    const res = await db.query(
      `INSERT INTO users
        (uuid, display_name, preferred_language, role, password_hash, is_demo, demo_variant, email_verified, phone_verified)
       VALUES (?, ?, ?, 'demo', ?, 1, ?, 1, 1)`,
      [
        accountSpec.uuid || crypto.randomUUID(),
        accountSpec.displayName,
        accountSpec.preferredLanguage,
        passwordHash,
        accountSpec.demoVariant
      ]
    );
    userId = res.insertId;
    created = true;
  }

  // Ensure both email and mobile login identifiers resolve to the exact same user
  await db.query(
    `INSERT IGNORE INTO user_auth_identifiers
      (user_id, identifier_type, identifier_value, is_primary, is_demo_only)
     VALUES (?, 'email', ?, 1, 1)`,
    [userId, accountSpec.email]
  );

  await db.query(
    `INSERT IGNORE INTO user_auth_identifiers
      (user_id, identifier_type, identifier_value, is_primary, is_demo_only)
     VALUES (?, 'mobile', ?, 1, 1)`,
    [userId, accountSpec.mobile]
  );

  // Only create farmer_profiles if missing so re-seeding never overwrites farmer edits
  const profileRows = await db.query('SELECT user_id FROM farmer_profiles WHERE user_id = ? LIMIT 1', [userId]);
  if (!profileRows.length) {
    await db.query(
      `INSERT INTO farmer_profiles
        (user_id, primary_language, additional_languages_json, onboarding_step, onboarding_completed,
         state, district, taluka, village, location_method, approx_cultivated_acres, primary_objective, data_origin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        accountSpec.preferredLanguage,
        JSON.stringify(accountSpec.demoVariant === 'filled' ? ['hi', 'en'] : []),
        accountSpec.onboardingStep,
        accountSpec.onboardingCompleted,
        accountSpec.state,
        accountSpec.district,
        accountSpec.taluka,
        accountSpec.village,
        accountSpec.demoVariant === 'filled' ? 'demo_synthetic' : 'none',
        accountSpec.approxCultivatedAcres,
        accountSpec.primaryObjective,
        accountSpec.dataOrigin
      ]
    );
  }

  await db.query('INSERT IGNORE INTO notification_preferences (user_id) VALUES (?)', [userId]);

  if (accountSpec.demoVariant === 'filled') {
    await createNotificationIfUnique(db, {
      userId,
      category: 'info',
      titleText: 'Synthetic Demo Profile Active (Ganesh Patil)',
      bodyText: 'You are viewing the fictional 10-acre Latur/Udgir sample farm. Records marked Sample data are synthetic demonstration fixtures.',
      whyItMatters: 'Keeps real farm decisions separate from demonstration fixtures.',
      whatToDo: 'Explore the profile, crop planner, weather dashboard, or Scenario Lab.',
      reliabilityLabel: 'Demo synthetic fixture',
      dedupeKey: 'phase1-demo-filled-welcome',
      dataOrigin: 'demo_synthetic',
      sourceName: 'K.R.U.S.H.I Demo Seed'
    });
  } else {
    await createNotificationIfUnique(db, {
      userId,
      category: 'info',
      titleText: 'Welcome — Blank Farmer Profile',
      bodyText: 'Start onboarding step by step to add your location, plots, and cultivation arrangements.',
      whyItMatters: 'Your profile starts empty with zero pre-filled plots or synthetic history.',
      whatToDo: 'Complete Step 1 of onboarding at your own pace.',
      reliabilityLabel: 'System welcome note',
      dedupeKey: 'phase1-demo-blank-welcome',
      dataOrigin: 'system_rule',
      sourceName: 'K.R.U.S.H.I'
    });
  }

  if (created) {
    await recordAuditEvent(db, {
      userId,
      actorUserId: userId,
      entityType: 'user',
      entityId: userId,
      action: 'seed_demo_account',
      summary: `Seeded ${accountSpec.demoVariant} demo account (${accountSpec.displayName})`,
      dataOrigin: accountSpec.dataOrigin
    });
  }

  return { userId, created };
}
