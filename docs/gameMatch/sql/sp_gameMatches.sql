-- ============================================================
-- Matches of the game Quinto Asalto. Called only by the game server.
--   started   = inserts the match; repeated, returns the row it already has.
--   finished  = saves the result of a 'started' match (roundsPlayed and both scores required).
--   abandoned = closes a 'started' match that did not end; its numbers are optional.
-- A closed match never changes again: repeating a call returns it as it is.
-- The times are the database's (UTC); whatever the caller sends is ignored.
-- Answer: {"result":[{"gameMatches":[{gameMatchId, matchKey, status}]}]} or {"error", "code"}.
-- Table: sql/migrations/2026-12-30_gameMatches.sql (run it first)
-- ============================================================
CREATE OR ALTER PROCEDURE [dbo].[sp_gameMatches]
    @pjsonfile NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @error NVARCHAR(100) = NULL, @code NVARCHAR(30) = NULL;
    DECLARE @item NVARCHAR(MAX), @action NVARCHAR(40), @matchKey NVARCHAR(100);
    DECLARE @entryMode NVARCHAR(40), @mapCode NVARCHAR(100), @teamSize INT, @humanCount INT, @botCount INT;
    DECLARE @roundsPlayed INT, @scoreJade INT, @scoreCempasuchil INT, @dropCount INT, @reconnectCount INT;
    DECLARE @averageTickMs DECIMAL(9,3), @slowestTickMs DECIMAL(9,3), @lateTickCount INT;

    BEGIN TRY
        IF ISJSON(@pjsonfile) = 1
            SET @item = JSON_QUERY(@pjsonfile, '$.gameMatches[0]');

        SELECT
            @action           = JSON_VALUE(@item, '$.action'),
            @matchKey         = LOWER(JSON_VALUE(@item, '$.matchKey')),
            @entryMode        = JSON_VALUE(@item, '$.entryMode'),
            @mapCode          = JSON_VALUE(@item, '$.mapCode'),
            @teamSize         = TRY_CONVERT(INT, JSON_VALUE(@item, '$.teamSize')),
            @humanCount       = TRY_CONVERT(INT, JSON_VALUE(@item, '$.humanCount')),
            @botCount         = TRY_CONVERT(INT, JSON_VALUE(@item, '$.botCount')),
            @roundsPlayed     = TRY_CONVERT(INT, JSON_VALUE(@item, '$.roundsPlayed')),
            @scoreJade        = TRY_CONVERT(INT, JSON_VALUE(@item, '$.scoreJade')),
            @scoreCempasuchil = TRY_CONVERT(INT, JSON_VALUE(@item, '$.scoreCempasuchil')),
            @dropCount        = TRY_CONVERT(INT, JSON_VALUE(@item, '$.dropCount')),
            @reconnectCount   = TRY_CONVERT(INT, JSON_VALUE(@item, '$.reconnectCount')),
            @averageTickMs    = TRY_CONVERT(DECIMAL(9,3), JSON_VALUE(@item, '$.averageTickMs')),
            @slowestTickMs    = TRY_CONVERT(DECIMAL(9,3), JSON_VALUE(@item, '$.slowestTickMs')),
            @lateTickCount    = TRY_CONVERT(INT, JSON_VALUE(@item, '$.lateTickCount'));

        -- Checked before any transaction opens, so a bad call never rolls back its caller's.
        IF ISNULL(@action, N'') NOT IN (N'started', N'finished', N'abandoned')
            SELECT @error = N'Acción no válida', @code = N'INVALID_ACTION';
        ELSE IF @matchKey IS NULL OR LEN(@matchKey) <> 36 OR TRY_CONVERT(UNIQUEIDENTIFIER, @matchKey) IS NULL
            SELECT @error = N'matchKey no válido', @code = N'INVALID_DATA';
        ELSE IF @action = N'started' AND (ISNULL(@entryMode, N'') NOT IN (N'quick', N'private', N'bots')
                OR ISNULL(LEN(@mapCode), 0) NOT BETWEEN 1 AND 30 OR ISNULL(@teamSize, 0) NOT BETWEEN 1 AND 5
                OR ISNULL(@humanCount, -1) < 0 OR ISNULL(@botCount, -1) < 0)
            SELECT @error = N'Datos de inicio no válidos', @code = N'INVALID_DATA';
        ELSE IF @action = N'finished' AND (@roundsPlayed IS NULL OR @scoreJade IS NULL OR @scoreCempasuchil IS NULL)
            SELECT @error = N'Falta el resultado', @code = N'INVALID_DATA';
        ELSE IF @roundsPlayed NOT BETWEEN 0 AND 15 OR @scoreJade < 0 OR @scoreCempasuchil < 0 OR @dropCount < 0
                OR @reconnectCount < 0 OR @averageTickMs < 0 OR @slowestTickMs < 0 OR @lateTickCount < 0
            SELECT @error = N'Resultado no válido', @code = N'INVALID_DATA';

        IF @error IS NULL
        BEGIN
            BEGIN TRANSACTION;

            IF @action = N'started'
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM dbo.gameMatches WITH (UPDLOCK, HOLDLOCK) WHERE matchKey = @matchKey)
                    INSERT INTO dbo.gameMatches (matchKey, entryMode, mapCode, teamSize, humanCount, botCount, serverVersion)
                    VALUES (@matchKey, @entryMode, @mapCode, @teamSize, @humanCount, @botCount,
                            LEFT(JSON_VALUE(@item, '$.serverVersion'), 50));
            END
            ELSE
                UPDATE dbo.gameMatches WITH (UPDLOCK, HOLDLOCK)
                SET status           = @action,
                    endedAt          = SYSUTCDATETIME(),
                    updated_at       = SYSUTCDATETIME(),
                    roundsPlayed     = @roundsPlayed,
                    scoreJade        = @scoreJade,
                    scoreCempasuchil = @scoreCempasuchil,
                    dropCount        = @dropCount,
                    reconnectCount   = @reconnectCount,
                    averageTickMs    = @averageTickMs,
                    slowestTickMs    = @slowestTickMs,
                    lateTickCount    = @lateTickCount
                WHERE matchKey = @matchKey AND status = N'started';

            COMMIT TRANSACTION;

            IF NOT EXISTS (SELECT 1 FROM dbo.gameMatches WHERE matchKey = @matchKey)
                SELECT @error = N'La partida no existe', @code = N'NOT_FOUND';
        END;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        IF ERROR_NUMBER() IN (2601, 2627) BEGIN EXEC dbo.sp_duplicateKeyError; RETURN; END;
        SELECT (SELECT N'Error interno' AS error, 'INTERNAL' AS code, ERROR_NUMBER() AS errorNumber
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) AS [jsonResult];
        RETURN;
    END CATCH;

    IF @error IS NOT NULL
        SELECT (SELECT @error AS error, @code AS code FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) AS [jsonResult];
    ELSE
        SELECT (SELECT JSON_QUERY((SELECT gameMatchId, matchKey, status FROM dbo.gameMatches WHERE matchKey = @matchKey
                                   FOR JSON PATH)) AS gameMatches
                FOR JSON PATH, ROOT('result')) AS [jsonResult];
END;
GO
