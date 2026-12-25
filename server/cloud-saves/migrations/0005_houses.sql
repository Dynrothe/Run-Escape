-- Player-owned houses open to visitors (houses.mjs). Each is its house code, as the game made it:
-- furniture and a name from the game's own lists, nothing typed and nobody's name.
CREATE TABLE houses (
    -- The start of the SHA-256 of the owner's key, as hex. Shown to visitors, and says nothing
    -- about the key.
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    -- Rests taken there, and those of its last day of them (days since 1970, UTC), for its cap
    guests INTEGER NOT NULL DEFAULT 0,
    guests_day INTEGER NOT NULL DEFAULT 0,
    guests_today INTEGER NOT NULL DEFAULT 0,
    -- 0 on the list, 1 off it (its owner's not looked in for a while), 2 closed by its owner, with
    -- its code gone. Kept a while either way: its guests may not be paid for yet, and an older copy
    -- of its owner's save mustn't open it again.
    state INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- The list only reads what's on it
CREATE INDEX houses_popular ON houses(guests DESC) WHERE state = 0;
CREATE INDEX houses_open ON houses(id) WHERE state = 0;

-- Houses put up or changed, and rests taken, each UTC day, for the daily caps
ALTER TABLE daily_intake ADD COLUMN houses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE daily_intake ADD COLUMN guests INTEGER NOT NULL DEFAULT 0;

CREATE TRIGGER houses_intake AFTER INSERT ON houses
BEGIN
    INSERT INTO daily_intake (day, houses) VALUES (strftime('%Y-%m-%d', NEW.updated_at / 1000, 'unixepoch'), 1)
    ON CONFLICT(day) DO UPDATE SET houses = houses + 1;
END;

CREATE TRIGGER houses_changed AFTER UPDATE OF code ON houses WHEN NEW.state = 0
BEGIN
    INSERT INTO daily_intake (day, houses) VALUES (strftime('%Y-%m-%d', NEW.updated_at / 1000, 'unixepoch'), 1)
    ON CONFLICT(day) DO UPDATE SET houses = houses + 1;
END;

CREATE TRIGGER houses_guests AFTER UPDATE OF guests ON houses
BEGIN
    INSERT INTO daily_intake (day, guests) VALUES (strftime('%Y-%m-%d', NEW.guests_day * 86400, 'unixepoch'), 1)
    ON CONFLICT(day) DO UPDATE SET guests = guests + 1;
END;
