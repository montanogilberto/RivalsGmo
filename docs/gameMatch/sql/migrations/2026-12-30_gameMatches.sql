-- =============================================================================
-- dbo.gameMatches — one row per match of the game Quinto Asalto (repo RivalsGmo)
-- =============================================================================
-- WHY: the four observability tables hold events and errors, but have no typed columns to
--      answer how many matches finish, how many players get disconnected or whether the
--      server keeps its 33 ms tick. Errors of the game keep going to applicationLogs.
-- PLATFORM table: no companyId on purpose, like jobHeartbeats. No personal data, only counts.
-- Writer: the game server, through POST /gameMatches (worker key) → sql/sp_gameMatches.sql
-- A row still 'started' after 60 minutes = the server died in the middle of the match.
-- Run order: this file → sp_gameMatches.sql. Needs dbo.sp_duplicateKeyError.
-- Safe to re-run. ROLLBACK: 2026-12-30_gameMatches_ROLLBACK.sql
-- =============================================================================

IF OBJECT_ID(N'dbo.gameMatches', N'U') IS NULL
CREATE TABLE [dbo].[gameMatches] (
    gameMatchId      INT IDENTITY(1,1) NOT NULL,
    matchKey         NVARCHAR(36) NOT NULL,
    status           NVARCHAR(20) NOT NULL CONSTRAINT DF_gameMatches_status DEFAULT N'started',
    entryMode        NVARCHAR(20) NOT NULL,
    mapCode          NVARCHAR(30) NOT NULL,
    teamSize         INT NOT NULL,
    humanCount       INT NOT NULL,
    botCount         INT NOT NULL,
    startedAt        DATETIME2 NOT NULL CONSTRAINT DF_gameMatches_startedAt DEFAULT SYSUTCDATETIME(),
    endedAt          DATETIME2 NULL,
    roundsPlayed     INT NULL,
    scoreJade        INT NULL,
    scoreCempasuchil INT NULL,
    dropCount        INT NULL,
    reconnectCount   INT NULL,
    averageTickMs    DECIMAL(9,3) NULL,
    slowestTickMs    DECIMAL(9,3) NULL,
    lateTickCount    INT NULL,
    serverVersion    NVARCHAR(50) NULL,
    created_At       DATETIME2 NOT NULL CONSTRAINT DF_gameMatches_created_At DEFAULT SYSUTCDATETIME(),
    updated_at       DATETIME2 NULL,
    CONSTRAINT PK_gameMatches PRIMARY KEY CLUSTERED (gameMatchId),
    CONSTRAINT UQ_gameMatches_matchKey UNIQUE NONCLUSTERED (matchKey),
    CONSTRAINT CK_gameMatches_status CHECK (status IN ('started', 'finished', 'abandoned')),
    CONSTRAINT CK_gameMatches_entryMode CHECK (entryMode IN ('quick', 'private', 'bots')),
    CONSTRAINT CK_gameMatches_teamSize CHECK (teamSize BETWEEN 1 AND 5),
    -- A NULL makes a CHECK pass, so these also hold before the match ends.
    CONSTRAINT CK_gameMatches_counts CHECK (humanCount >= 0 AND botCount >= 0 AND roundsPlayed BETWEEN 0 AND 15
        AND scoreJade >= 0 AND scoreCempasuchil >= 0 AND dropCount >= 0 AND reconnectCount >= 0
        AND averageTickMs >= 0 AND slowestTickMs >= 0 AND lateTickCount >= 0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_gameMatches_startedAt' AND object_id = OBJECT_ID(N'dbo.gameMatches'))
    CREATE NONCLUSTERED INDEX IX_gameMatches_startedAt ON dbo.gameMatches (startedAt);
GO
