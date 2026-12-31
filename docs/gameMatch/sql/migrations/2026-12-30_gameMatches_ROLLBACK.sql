-- =============================================================================
-- ROLLBACK of 2026-12-30_gameMatches.sql and sp_gameMatches.sql
-- =============================================================================
-- DELETES every saved match summary. Nothing else depends on this table.
-- First stop the game server from calling POST /gameMatches. Safe to re-run.
-- =============================================================================

DROP PROCEDURE IF EXISTS [dbo].[sp_gameMatches];
DROP TABLE IF EXISTS [dbo].[gameMatches];
GO
