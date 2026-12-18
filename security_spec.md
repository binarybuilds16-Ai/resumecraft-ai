# ResumeCraft AI — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII & Owner Isolation**: All user profiles, resumes, version snapshots, Career Brain claims, imported sources, and job matches live under `/users/{uid}/**` and are readable/writable exclusively by the verified authenticated owner (`request.auth.uid == uid && request.auth.token.email_verified == true`).
2. **Relational Integrity**: Every resume version under `/users/{uid}/resumes/{resumeId}/versions/{versionId}` must reference an existing parent resume owned by `uid`, and its `resumeId` and `ownerId` are immutable after creation.
3. **Zero Shadow Fields & Bounded Payloads**: Every document creation enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, and every update enforces `affectedKeys().hasOnly(...)` combined with full `isValid[Entity]()` schema checks.
4. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must match `request.time` via `serverTimestamp()`, preventing backdated or spoofed timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read**: User B attempts `get` on `/users/userA/resumes/res1` -> `PERMISSION_DENIED`.
2. **Cross-Tenant List Scraping**: User B attempts `list` on `/users/userA/claims` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create` on `/users/{uid}` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (User)**: User A updates `/users/userA` injecting `{ isAdmin: true }` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. **Shadow Field Injection (Resume)**: User A creates resume with extra `{ aiVerifiedScore: 100 }` -> `PERMISSION_DENIED`.
6. **Owner Spoofing**: User A creates `/users/userA/resumes/r1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
7. **Immutable Field Tampering**: User A updates `/users/userA/resumes/r1` modifying `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: User A creates resume with 200-character or special-character document ID `../admin` -> `PERMISSION_DENIED` (`isValidId`).
9. **Resource Exhaustion (String Overflow)**: User A writes a 5,000-character resume title (max 140) -> `PERMISSION_DENIED`.
10. **Value Poisoning on Update**: User A updates `templateId` to `"custom_hacked"` (not in enum) -> `PERMISSION_DENIED`.
11. **Orphaned Version Snapshot**: User A creates a version under a nonexistent `resumeId` -> `PERMISSION_DENIED` (`exists()` check).
12. **Client Timestamp Spoofing**: User A creates a claim with hardcoded past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
