-- Module 4, Member Records: the member's portal (MEMBER) user, for MemberApi.findPortalUserId.
-- Null while the member has no portal account. No FK yet: users come with the auth module, which
-- will set this when it creates the account.
ALTER TABLE member ADD COLUMN portal_user_id UUID;
