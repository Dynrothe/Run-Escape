import { ARCHIVE_HEART_MIDDLE, ARCHIVE_PORTALS } from "../content/archiveHeart";
import { REVIVE_IMMUNITY_SECONDS, REVIVE_SECONDS, getPartyScale } from "../content/coop";
import { getEnemy } from "../content/enemies";
import { HARD_XP, getHardScale } from "../content/hard";
import { CASKET_GEAR, GEAR_SLOTS, UTILITY } from "../content/items";
import { getMap, isCoopMap } from "../content/maps";
import { ARCHIVIST_ID, OCELLUS_ID } from "../content/ocellus";
import { getPowerUp } from "../content/powerups";
import { OLD_MAN_OFFERS, getRandomEvent } from "../content/randomEvents";
import { GearSlot, emptyStats } from "../content/types";
import { getWeapon } from "../content/weapons";
import { CASKET_DROP_CHANCE } from "./Loot";
import { Hero, HeroOptions, Sim, SimOptions, TICKS_PER_SECOND } from "./Sim";
import { Enemy } from "./entities";
import { fm, usePortableMath } from "./fmath";
import { applyFrameEvent, cleanAction, syncHash } from "./lockstep";
import { archiveHeartGrid } from "./world/testArchiveHeart";
import { makeGrid } from "./world/testGrid";

function openField(): string[] {
    const size = 72;
    const rows: string[] = [];
    for (let y = 0; y < size; y++) {
        let row = "";
        for (let x = 0; x < size; x++) {
            const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
            row += edge ? "#" : ".";
        }
        rows.push(row);
    }
    return rows;
}

function hero(characterId: string, name = characterId): HeroOptions {
    return { name, characterId, metaStats: emptyStats() };
}

function createParty(
    characters: string[],
    seed = 1,
    focus = 0,
    hard = false,
    options: Partial<SimOptions> = {},
): Sim {
    return new Sim({
        grid: makeGrid(openField(), 1000, 1000),
        characterId: "",
        metaStats: emptyStats(),
        seed,
        spawnX: 1036.5,
        spawnY: 1036.5,
        party: characters.map((id) => hero(id)),
        focus,
        hard,
        ...options,
    });
}

// Plays both heroes round in circles, everyone taking their first choice
function play(sim: Sim, ticks: number): void {
    for (let i = 0; i < ticks && !sim.runOver; i++) {
        for (const h of sim.heroes) {
            if (h.pendingLevelUps > 0) {
                sim.as(h.index, () => sim.choose(0));
            }
            if (h.chests.length > 0) {
                sim.as(h.index, () => sim.resolveChest("take"));
            }
            if (sim.offer?.hero === h.index) {
                sim.as(h.index, () => sim.leaveEvent());
            }
            const angle = (sim.tick / TICKS_PER_SECOND) * 0.8 + h.index;
            sim.setInput(h.index, fm.cos(angle), fm.sin(angle));
        }
        sim.step();
        sim.takeEvents();
    }
}

// Poisons a hero with no ring of life, so they go down within a second
function down(sim: Sim, hero: Hero): void {
    hero.revivesLeft = 0;
    hero.player.hp = 1;
    hero.player.poisonDamage = 5;
    hero.player.poisonEnd = sim.tick + TICKS_PER_SECOND + 1;
    for (let i = 0; i < TICKS_PER_SECOND + 2 && !hero.down; i++) {
        sim.step();
    }
    expect(hero.down).toBe(true);
}

// Puts a hero beside a downed one, standing still
function standOver(hero: Hero, downed: Hero): void {
    hero.player.x = hero.player.prevX = downed.player.x + 0.5;
    hero.player.y = hero.player.prevY = downed.player.y;
    hero.moveX = hero.moveY = 0;
}

// What two copies of a run have to agree on
function fingerprint(sim: Sim): string {
    return JSON.stringify({
        tick: sim.tick,
        xp: sim.xp,
        kills: sim.kills,
        coins: sim.coins,
        state: sim.state,
        heroes: sim.heroes.map((h) => [h.player.x, h.player.y, h.player.hp, h.weapons.length]),
        enemies: sim.enemies.map((e) => [e.uid, e.x, e.y, e.hp]),
    });
}

describe("co-op", () => {
    afterEach(() => usePortableMath(false));

    it("a guest hero's slash hits across its arc and credits that hero", () => {
        usePortableMath(true);
        const sim = createParty(["warrior", "warrior"]);
        sim.heroes[0].weapons = [];
        const guest = sim.heroes[1];
        guest.player.x += 8;
        const enemies = [
            [1, 0],
            [1.1, 1.4],
        ].map(([dx, dy]) => {
            const enemy = sim.spawnEnemy(getEnemy("goblin"), "normal", {
                x: guest.player.x + dx,
                y: guest.player.y + dy,
            })!;
            enemy.hp = enemy.maxHp = 1e6;
            enemy.frozen = 1e6;
            return enemy;
        });
        guest.weapons[0].cooldown = 0;
        sim.step();
        const events = sim.takeEvents();
        const damage = events.filter((event) => event.type === "damage");
        for (const enemy of enemies) {
            const hits = damage.filter((event) => event.enemyUid === enemy.uid);
            expect(hits).toHaveLength(1);
        }
        expect(guest.damageBySource["weapon:scimitar"]).toBe(
            damage.reduce((total, event) => total + event.amount, 0),
        );
        expect(sim.heroes[0].damageBySource).toEqual({});
    });

    it("the Imbued heart boosts only its collector and follows that hero on screen", () => {
        const sim = createParty(["wizard", "wizard"]);
        const [a, b] = sim.heroes;
        a.weapons = b.weapons = [];
        b.player.x += 5;
        sim.dropPowerUp("imbued_heart", b.player.x, b.player.y);
        sim.step();
        expect(a.stats.magicMight).toBe(0);
        expect(a.buffs).toEqual([]);
        expect(b.stats.magicMight).toBeCloseTo(0.2);
        expect(b.buffs).toHaveLength(1);
        expect(sim.effects).toContainEqual(expect.objectContaining({ spotAnim: 1316, hero: 1 }));
        sim.tick = b.buffs[0].endTick - 1;
        sim.step();
        expect(a.stats.magicMight).toBe(0);
        expect(b.stats.magicMight).toBe(0);
        expect(b.buffs).toEqual([]);
    });

    it("the Imbued heart drops only with a mage in the party, and waits on the ground for one", () => {
        const melee = createParty(["warrior", "ranger"]);
        const meleeRolls = Array.from({ length: 300 }, () => melee["rollPowerUpId"]());
        expect(meleeRolls).not.toContain("imbued_heart");

        const sim = createParty(["warrior", "wizard"]);
        const [warrior, wizard] = sim.heroes;
        warrior.weapons = wizard.weapons = [];
        expect(Array.from({ length: 300 }, () => sim["rollPowerUpId"]())).toContain("imbued_heart");
        wizard.player.x += 5;
        sim.dropPowerUp("imbued_heart", warrior.player.x, warrior.player.y);
        const heart = sim.pickups.find((p) => p.powerUp === "imbued_heart")!;
        sim.step();
        expect(warrior.buffs).toEqual([]);
        expect(sim.pickups).toContain(heart);
        wizard.player.x = heart.x;
        wizard.player.y = heart.y;
        sim.step();
        expect(sim.pickups).not.toContain(heart);
        expect(wizard.stats.magicMight).toBeCloseTo(0.2);
        expect(warrior.buffs).toEqual([]);
    });

    it("gives each hero the hard Thanksgiving victory trophy", () => {
        const sim = createParty(["warrior", "wizard"], 1, 0, true, { mapId: "thanksgiving" });
        const boss = sim.spawnEnemy(getEnemy("freaky_forester"), "finalBoss", {
            x: 1040,
            y: 1040,
        })!;
        sim.damageEnemy(boss, 1e9, 0, sim.player.x, sim.player.y);
        sim.damageEnemy(boss, 1e9, 0, sim.player.x, sim.player.y);
        expect(sim.state).toBe("victory");
        for (const hero of sim.heroes) {
            expect(sim.as(hero.index, () => sim.getResult().trophies)).toContain("golden_egg");
        }
    });

    it("gives each player a hero of their own, apart at the start", () => {
        const sim = createParty(["warrior", "wizard"]);
        expect(sim.heroes).toHaveLength(2);
        const [a, b] = sim.heroes;
        expect(a.weapons[0].def.id).not.toBe(b.weapons[0].def.id);
        expect(Math.hypot(a.player.x - b.player.x, a.player.y - b.player.y)).toBeGreaterThan(1);
        // The fields read the focus hero's
        expect(sim.player).toBe(a.player);
        expect(createParty(["warrior", "wizard"], 1, 1).player).not.toBe(a.player);
    });

    it.each([2, 3, 4])("keeps gear and effects isolated across %i heroes", (partySize) => {
        const characters = Array.from({ length: partySize }, (_, index) =>
            index % 2 === 0 ? "warrior" : "wizard",
        );
        const sim = createParty(characters);

        for (const hero of sim.heroes) {
            const gear: Partial<Record<GearSlot, string>> = {};
            GEAR_SLOTS.forEach((slot, slotIndex) => {
                const choices = CASKET_GEAR.filter((item) => item.slot === slot.id);
                expect(choices.length).toBeGreaterThan(0);
                gear[slot.id] = choices[(hero.index + slotIndex) % choices.length].id;
            });
            sim.as(hero.index, () => {
                sim.gear = gear;
                sim.applyPlayerEffect(
                    hero.index % 2 === 0
                        ? {
                              kind: "debuff",
                              id: `stress-debuff:${hero.index}`,
                              name: `Party drain ${hero.index}`,
                              iconObjId: 698,
                              stats: { armor: -0.2 },
                              seconds: 30,
                          }
                        : {
                              kind: "drowsy",
                              id: `stress-drowsy:${hero.index}`,
                              name: `Party drowsy ${hero.index}`,
                              iconObjId: 698,
                              moveSpeed: -0.1,
                              bossInterval: 3,
                              seconds: 30,
                          },
                );
            });
        }

        const states = sim.heroes.map((hero) =>
            sim.as(hero.index, () => ({
                gear: { ...sim.gear },
                debuffs: sim.debuffs.map((debuff) => debuff.id),
            })),
        );
        states.forEach((state) => {
            expect(Object.keys(state.gear)).toHaveLength(GEAR_SLOTS.length);
            expect(state.debuffs).toHaveLength(1);
            expect(state.debuffs[0]).toMatch(/^stress-(debuff|drowsy):/);
        });
    });

    it("keeps each player's own runes going round when they share the weapon", () => {
        const sim = createParty(["seer", "seer"]);
        const [a, b] = sim.heroes;
        const runes = (index: number) => sim.projectiles.filter((p) => p.orbit && p.hero === index);
        // Cast on the same tick
        a.weapons[0].cooldown = b.weapons[0].cooldown = 0;
        sim.step();
        expect(runes(0).length).toBeGreaterThan(0);
        expect(runes(1).length).toBeGreaterThan(0);
        // Used again by one of them, only that one's are replaced
        const before = runes(0);
        const others = runes(1);
        b.weapons[0].cooldown = 1e9;
        a.weapons[0].cooldown = 0;
        sim.step();
        expect(runes(0).some((p) => before.includes(p))).toBe(false);
        expect(runes(1)).toEqual(others);
    });

    it("has enemies go for whoever's nearest", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        b.player.x = b.player.prevX = a.player.x + 20;
        const enemy = sim.spawnEnemy(getEnemy("goblin"), "normal", {
            x: b.player.x + 4,
            y: b.player.y,
        })!;
        const start = Math.hypot(enemy.x - b.player.x, enemy.y - b.player.y);
        for (let i = 0; i < 25; i++) {
            sim.step();
        }
        expect(Math.hypot(enemy.x - b.player.x, enemy.y - b.player.y)).toBeLessThan(start);
    });

    it("waits for everyone's level up, each with their own choices", () => {
        const sim = createParty(["warrior", "wizard"]);
        sim.xp = 1e4;
        sim.step();
        expect(sim.state).toBe("levelUp");
        const [a, b] = sim.heroes;
        expect(a.choices.length).toBeGreaterThan(0);
        expect(b.choices.length).toBeGreaterThan(0);
        expect(a.pendingLevelUps).toBe(b.pendingLevelUps);
        while (a.pendingLevelUps > 0) {
            sim.as(0, () => sim.choose(0));
        }
        expect(sim.state).toBe("levelUp");
        expect(sim.waitingOn).toEqual([b]);
        while (b.pendingLevelUps > 0) {
            sim.as(1, () => sim.choose(0));
        }
        expect(sim.state).toBe("playing");
    });

    it("carries on while anyone's up, and the fallen stay down on their own", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        expect(sim.runOver).toBe(false);
        expect(sim.takeEvents().some((e) => e.type === "heroDown" && e.hero === 1)).toBe(true);
        // Nobody near them, so they stay down
        a.player.x = b.player.x + 10;
        a.player.y = b.player.y;
        for (let i = 0; i < 10 * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(true);
        expect(b.player.hp).toBe(0);
        expect(b.revive).toBeUndefined();
    });

    it("brings a downed player back when a teammate stands over them for five seconds", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        sim.takeEvents();
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND - 1; i++) {
            sim.step();
        }
        expect(b.down).toBe(true);
        expect(b.revive).toEqual({ hero: 0, ticks: REVIVE_SECONDS * TICKS_PER_SECOND - 1 });
        sim.step();
        expect(b.down).toBe(false);
        expect(sim.isUp(b)).toBe(true);
        expect(b.revive).toBeUndefined();
        expect(b.revived).toBe(1);
        expect(b.player.hp).toBe(Math.round(b.player.maxHp * 0.75));
        expect(b.player.deathTick).toBe(-1);
        expect(sim.isImmune(b)).toBe(true);
        expect(b.immuneEndTick).toBe(sim.tick + REVIVE_IMMUNITY_SECONDS * TICKS_PER_SECOND);
        expect(sim.takeEvents()).toContainEqual({ type: "heroRevived", by: 0, hero: 1 });
    });

    it("lets a revived player pick things up while they're immune", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(sim.isImmune(b)).toBe(true);
        // The teammate's away, so the food and casket at b's feet are b's
        a.player.x = a.player.prevX = b.player.x + 20;
        const hp = b.player.hp;
        sim.dropPickup("food", b.player.x, b.player.y, 10);
        sim.dropPickup("casket", b.player.x + 0.2, b.player.y, 1, { tier: "easy" });
        for (let i = 0; i < 5; i++) {
            sim.step();
        }
        expect(sim.pickups).toHaveLength(0);
        expect(b.player.hp).toBeGreaterThan(hp);
        expect(b.chests).toHaveLength(1);
    });

    it("gives every player who's up a casket's item of their own, as one casket opened", () => {
        const sim = createParty(["warrior", "wizard", "ranger"]);
        const [a, b, c] = sim.heroes;
        down(sim, c);
        const coins = sim.coins;
        sim.dropPickup("casket", a.player.x + 0.2, a.player.y, 1, { tier: "easy" });
        for (let i = 0; i < 5; i++) {
            sim.step();
        }
        expect(sim.pickups.filter((p) => p.kind === "casket")).toHaveLength(0);
        expect(a.chests).toHaveLength(1);
        expect(b.chests).toHaveLength(1);
        // Down, they miss out
        expect(c.chests).toHaveLength(0);
        // Its coins are the party's, paid once
        const paid = a.chests[0].coins;
        expect(paid).toBeGreaterThan(0);
        expect(b.chests[0].coins).toBe(paid);
        expect(sim.coins).toBe(coins + paid);
        expect(sim.state).toBe("chest");
        // The run waits for both
        sim.as(a.index, () => sim.resolveChest("take"));
        expect(sim.state).toBe("chest");
        sim.as(b.index, () => sim.resolveChest("take"));
        expect(sim.state).toBe("playing");
        expect(sim.casketsOpened).toBe(1);
        // The results screen credits whoever picked it up
        expect([a.casketsOpened, b.casketsOpened, c.casketsOpened]).toEqual([1, 0, 0]);
    });

    it("rolls a teammate's item from a casket on their own banishes", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        // a picks it up; b has banished everything a casket holds but a shark
        b.player.x = b.player.prevX = a.player.x + 5;
        for (const item of [...CASKET_GEAR, ...UTILITY]) {
            if (item.id !== "shark") {
                b.banishedItems.add(item.id);
            }
        }
        sim.dropPickup("casket", a.player.x + 0.2, a.player.y, 1, { tier: "easy" });
        for (let i = 0; i < 5; i++) {
            sim.step();
        }
        expect(a.chests).toHaveLength(1);
        expect(b.chests.map((chest) => chest.itemId)).toEqual(["shark"]);
        expect(a.chests[0].uid).toBeLessThan(b.chests[0].uid);
    });

    it("starts a revive over when the teammate steps away", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        standOver(a, b);
        for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.revive?.ticks).toBe(3 * TICKS_PER_SECOND);
        a.player.x = b.player.x + 3;
        sim.step();
        expect(b.revive).toBeUndefined();
        standOver(a, b);
        for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(true);
        expect(b.revive?.ticks).toBe(3 * TICKS_PER_SECOND);
    });

    it("revives once a run, with 75% of their hitpoints", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        expect(sim.revivesLeftFor(b)).toBe(1);
        down(sim, b);
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(false);
        expect(b.player.hp).toBe(Math.round(b.player.maxHp * 0.75));
        b.immuneEndTick = sim.tick;
        down(sim, b);
        expect(sim.canBeRevived(b)).toBe(false);
        expect(sim.revivesLeftFor(b)).toBe(0);
    });

    it("gives extra revives from a Prayer cape in a casket, taken at once", () => {
        const sim = createParty(["warrior", "wizard"]);
        const b = sim.heroes[1];
        const slots = b.inventory.filter((slot) => slot !== null).length;
        sim.as(1, () => {
            sim["applyChest"](
                { uid: 1, tier: "master", itemId: "prayer_cape", coins: 0, upgrades: 0 },
                "take",
            );
        });
        expect(b.extraRevives).toBe(1);
        expect(sim.revivesLeftFor(b)).toBe(2);
        expect(b.inventory.filter((slot) => slot !== null).length).toBe(slots);
        expect(sim.takeEvents()).toContainEqual({ type: "extraRevive", hero: 1 });
    });

    it("sells extra revives through the Mysterious Old Man, in co-op only", () => {
        const sim = createParty(["warrior", "wizard"]);
        const b = sim.heroes[1];
        sim.coins = 1000;
        const def = getRandomEvent("mysterious_old_man");
        sim.as(1, () => sim["openOffer"](def, [{ kind: "revive", price: 300, sold: false }]));
        expect(sim.as(1, () => sim.chooseEventOption(0))).toBe(true);
        expect(sim.coins).toBe(700);
        expect(b.extraRevives).toBe(1);
        expect(sim.state).toBe("playing");
        // He has one now and then for a party, never for a player on their own
        const offered = (party: Sim) => {
            let times = 0;
            for (let i = 0; i < 200; i++) {
                if (party["rollOldManOptions"]().some((o) => o.kind === "revive")) {
                    times++;
                }
            }
            return times;
        };
        expect(offered(sim)).toBeGreaterThan(0);
        expect(offered(sim)).toBeLessThan(100);
        expect(offered(createParty(["warrior"]))).toBe(0);
        expect(sim["rollOldManOptions"]()).toHaveLength(OLD_MAN_OFFERS);
    });

    it("revives with 75%, 50% then 25% of their hitpoints with extra revives, then no more", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        b.extraRevives = 2;
        for (const fraction of [0.75, 0.5, 0.25]) {
            down(sim, b);
            expect(sim.canBeRevived(b)).toBe(true);
            standOver(a, b);
            for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
                sim.step();
            }
            expect(b.down).toBe(false);
            expect(b.player.hp).toBe(Math.round(b.player.maxHp * fraction));
            // Let the immunity pass, or they can't go down again
            b.immuneEndTick = sim.tick;
        }
        expect(sim.revivesLeftFor(b)).toBe(0);
        down(sim, b);
        expect(sim.canBeRevived(b)).toBe(false);
        standOver(a, b);
        for (let i = 0; i < 2 * REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(true);
        expect(b.revive).toBeUndefined();
    });

    it("keeps enemies off a revived player, and nothing hurts them, until it wears off", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(sim.isImmune(b)).toBe(true);
        const hp = b.player.hp;
        expect(sim.as(1, () => sim["damagePlayer"](50, "goblin", false))).toBe(0);
        expect(b.player.hp).toBe(hp);
        // A goblin beside them goes for the teammate across the field instead
        a.player.x = a.player.prevX = b.player.x + 20;
        const enemy = sim.spawnEnemy(getEnemy("goblin"), "normal", {
            x: b.player.x + 2,
            y: b.player.y,
        })!;
        const start = Math.hypot(enemy.x - a.player.x, enemy.y - a.player.y);
        for (let i = 0; i < 25; i++) {
            sim.step();
        }
        expect(Math.hypot(enemy.x - a.player.x, enemy.y - a.player.y)).toBeLessThan(start);
        expect(b.player.hp).toBe(hp);
        // Once it's worn off, they're fair game again
        b.immuneEndTick = sim.tick;
        sim.step();
        expect(sim.isImmune(b)).toBe(false);
        // The last of the blinking runs down
        for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(sim.as(1, () => sim["damagePlayer"](5, "goblin", false))).toBeGreaterThan(0);
    });

    it("scales the crowd back up when a player's revived", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        const goblin = getEnemy("goblin");
        const before = sim.spawnEnemy(goblin, "normal")!;
        down(sim, b);
        const whileDown = sim.spawnEnemy(goblin, "normal")!;
        expect(whileDown.maxHp).toBeLessThan(before.maxHp);
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(false);
        expect(sim.spawnEnemy(goblin, "normal")!.maxHp).toBe(before.maxHp);
    });

    it("offers a revived player the level ups the party had while they were down", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        sim.xp = 1e4;
        sim.step();
        expect(sim.state).toBe("levelUp");
        while (a.pendingLevelUps > 0) {
            sim.as(0, () => sim.choose(0));
        }
        expect(sim.state).toBe("playing");
        expect(b.pendingLevelUps).toBeGreaterThan(0);
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(false);
        expect(sim.state).toBe("levelUp");
        expect(sim.waitingOn).toEqual([b]);
        expect(b.choices.length).toBeGreaterThan(0);
    });

    it("gives a ring of life's revive before going down", () => {
        const sim = createParty(["warrior", "wizard"]);
        const b = sim.heroes[1];
        b.revivesLeft = 1;
        b.player.hp = 1;
        b.player.poisonDamage = 5;
        b.player.poisonEnd = sim.tick + TICKS_PER_SECOND + 1;
        for (let i = 0; i < TICKS_PER_SECOND + 2; i++) {
            sim.step();
        }
        expect(b.down).toBe(false);
        expect(b.revivesLeft).toBe(0);
        expect(b.player.hp).toBe(b.player.maxHp);
    });

    it("keeps a win from a hit on anyone later in the tick", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        a.revivesLeft = 1;
        const boss = sim.spawnEnemy(getEnemy("wise_old_man"), "finalBoss", {
            x: 1040.5,
            y: 1036.5,
        })!;
        sim.as(1, () => sim.damageEnemy(boss, 1e9, 0, b.player.x, b.player.y));
        expect(sim.state).toBe("victory");
        sim.as(0, () => sim["damagePlayer"](99999, "goblin", false));
        expect(sim.state).toBe("victory");
        expect(a.down).toBe(false);
        expect(a.revivesLeft).toBe(1);
    });

    it("wins with the final boss falling in the tick the last player does", () => {
        const sim = createParty(["warrior", "wizard"]);
        const boss = sim.spawnEnemy(getEnemy("wise_old_man"), "finalBoss", {
            x: 1040.5,
            y: 1036.5,
        })!;
        for (const h of sim.heroes) {
            h.revivesLeft = 0;
        }
        sim.as(1, () => sim["damagePlayer"](99999, "goblin", false));
        expect(sim.runOver).toBe(false);
        sim.as(0, () => sim["damagePlayer"](99999, "goblin", false));
        expect(sim.state).toBe("dead");
        // What the first to fall left behind (a projectile, a thrall) gets it
        sim.as(1, () => sim.damageEnemy(boss, 1e9, 0, boss.x, boss.y));
        expect(sim.state).toBe("victory");
    });

    it("ends the run when everyone's down or gone", () => {
        const sim = createParty(["warrior", "wizard"]);
        sim.leave(1);
        expect(sim.heroes[1].left).toBe(true);
        expect(sim.runOver).toBe(false);
        sim.leave(0);
        expect(sim.state).toBe("dead");
    });

    it("doesn't wait on a downed player's level ups", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        b.revivesLeft = 0;
        b.player.hp = 1;
        b.player.poisonDamage = 5;
        b.player.poisonEnd = sim.tick + TICKS_PER_SECOND + 1;
        for (let i = 0; i < TICKS_PER_SECOND + 2; i++) {
            sim.step();
        }
        expect(b.down).toBe(true);
        sim.xp = 1e4;
        sim.step();
        expect(sim.waitingOn).toEqual([a]);
        expect(b.choices).toEqual([]);
        // Choosing does nothing for them
        const weapons = b.weapons.length;
        sim.as(1, () => sim.choose(0));
        expect(b.weapons).toHaveLength(weapons);
        while (a.pendingLevelUps > 0) {
            sim.as(0, () => sim.choose(0));
        }
        expect(sim.state).toBe("playing");
    });

    it("doesn't let a downed player reroll or skip a level up", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        b.revivesLeft = 0;
        b.player.hp = 1;
        b.player.poisonDamage = 5;
        b.player.poisonEnd = sim.tick + TICKS_PER_SECOND + 1;
        for (let i = 0; i < TICKS_PER_SECOND + 2; i++) {
            sim.step();
        }
        expect(b.down).toBe(true);
        sim.xp = 1e4;
        sim.step();
        expect(sim.state).toBe("levelUp");
        expect(b.pendingLevelUps).toBeGreaterThan(0);
        sim.coins = 1000;
        const rerolls = b.rerollsLeft;
        expect(rerolls).toBeGreaterThan(0);
        expect(sim.as(1, () => sim.reroll())).toBe(false);
        expect(sim.as(1, () => sim.canSkip)).toBe(false);
        expect(sim.as(1, () => sim.skip())).toBe(false);
        // Nor as a guest's actions, over the network
        applyFrameEvent(sim, { frame: sim.tick, hero: 1, action: { kind: "reroll" } });
        applyFrameEvent(sim, { frame: sim.tick, hero: 1, action: { kind: "skip" } });
        expect(b.choices).toEqual([]);
        expect(b.rerollsLeft).toBe(rerolls);
        expect(b.skips).toBe(0);
        expect(sim.coins).toBe(1000);
        // The player who's up still can
        expect(sim.as(0, () => sim.reroll())).toBe(true);
        expect(sim.as(0, () => sim.skip())).toBe(true);
        expect(a.skips).toBe(1);
        expect(sim.coins).toBeLessThan(1000);
    });

    it("keeps each player's banishes and what they banished their own, over the network too", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        a.banishesLeft = 1;
        b.banishesLeft = 1;
        sim.xp = 1e4;
        sim.step();
        expect(sim.state).toBe("levelUp");
        b.choices = [{ kind: "newPassive", passiveId: "piety", quality: "common" }, ...b.choices];
        expect(cleanAction({ kind: "banish", index: 0 })).toEqual({ kind: "banish", index: 0 });
        expect(cleanAction({ kind: "banish", index: -1 })).toBeUndefined();
        expect(cleanAction({ kind: "banishChest" })).toEqual({ kind: "banishChest" });
        applyFrameEvent(sim, { frame: sim.tick, hero: 1, action: { kind: "banish", index: 0 } });
        expect([...b.banished]).toEqual(["piety"]);
        expect(b.banishesLeft).toBe(0);
        expect(a.banished.size).toBe(0);
        expect(a.banishesLeft).toBe(1);
    });

    it("doesn't wait on a player who left", () => {
        const sim = createParty(["warrior", "wizard"]);
        sim.xp = 1e4;
        sim.step();
        while (sim.heroes[0].pendingLevelUps > 0) {
            sim.as(0, () => sim.choose(0));
        }
        expect(sim.state).toBe("levelUp");
        sim.leave(1);
        expect(sim.state).toBe("playing");
    });

    it("has a visitor's offer chosen by whoever met them, the rest waiting", () => {
        const sim = createParty(["warrior", "wizard", "ranger"]);
        expect(sim.startRandomEvent(getRandomEvent("mysterious_old_man"))).toBe(true);
        const visitor = sim.visitor!;
        for (const h of sim.heroes) {
            h.player.x = visitor.x + 10;
        }
        sim.heroes[1].player.x = visitor.x + 0.5;
        sim.heroes[1].player.y = visitor.y;
        sim.step();
        expect(sim.state).toBe("event");
        expect(sim.offer?.hero).toBe(1);
        expect(sim.waitingOn.map((h) => h.index)).toEqual([1]);
        // Nobody else can buy or walk away for them
        sim.coins = 1e6;
        expect(sim.as(0, () => sim.chooseEventOption(0))).toBe(false);
        sim.as(2, () => sim.leaveEvent());
        expect(sim.state).toBe("event");
        // Leaving the party walks away from it
        sim.leave(1);
        expect(sim.offer).toBeUndefined();
        expect(sim.state).toBe("playing");
    });

    it("rolls a level up that was waiting behind an offer whose player left", () => {
        const sim = createParty(["warrior", "wizard"]);
        expect(sim.startRandomEvent(getRandomEvent("mysterious_old_man"))).toBe(true);
        const visitor = sim.visitor!;
        sim.heroes[0].player.x = visitor.x + 10;
        sim.heroes[1].player.x = visitor.x + 0.5;
        sim.heroes[1].player.y = visitor.y;
        sim.step();
        expect(sim.offer?.hero).toBe(1);
        // A level up that came in while the offer was open
        sim.heroes[0].pendingLevelUps = 1;
        sim.leave(1);
        expect(sim.state).toBe("levelUp");
        expect(sim.heroes[0].choices.length).toBeGreaterThan(0);
    });

    it("tags a hero's own events with who they're about", () => {
        const sim = createParty(["warrior", "wizard"]);
        sim.dropPickup("coins", sim.heroes[1].player.x, sim.heroes[1].player.y, 5);
        sim.step();
        const pickup = sim.takeEvents().find((e) => e.type === "pickup");
        expect(pickup?.hero).toBe(1);
    });

    it("ends only its own player's timer when a rampage is over", () => {
        const sim = createParty(["warrior", "wizard"]);
        const bob = getPowerUp("evil_bob");
        for (const h of sim.heroes) {
            h.weapons = [];
            h.player.invulnerable = 1e6;
        }
        // Both charge on until their time is up, when the first one's own
        // timer has already gone
        sim.as(0, () => sim.usePowerUp(bob));
        const first = sim.rampages[0];
        first.passesLeft = 100;
        play(sim, TICKS_PER_SECOND);
        sim.as(1, () => sim.usePowerUp(bob));
        sim.rampages.find((r) => r.hero === 1)!.passesLeft = 100;
        const theirs = sim.powerUps.find((p) => p.hero === 1)!;
        const end = theirs.endTick;
        for (let i = 0; i < 20 * TICKS_PER_SECOND && first.doneTick === -1; i++) {
            play(sim, 1);
        }
        expect(first.doneTick).not.toBe(-1);
        play(sim, 2);
        expect(sim.powerUps).toContain(theirs);
        expect(theirs.endTick).toBe(end);
    });

    it("keeps each player's burning ground their own", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        const def = getWeapon("toktz_mej_tal");
        const burn = (index: number) =>
            sim.as(index, () =>
                (sim as unknown as Record<string, Function>).burnGround(def.burns, def.levels[0]),
            );
        b.player.x = a.player.x;
        b.player.y = a.player.y;
        burn(0);
        const mine = sim.fires[0];
        // A pulse on someone else's fire lights one of their own, rather
        // than feeding (and being credited to) the other's
        burn(1);
        expect(sim.fires.map((fire) => fire.hero)).toEqual([0, 1]);
        const theirs = sim.fires[1];
        // Their fires going out for room are their own oldest
        for (let i = 1; sim.fires.includes(theirs) && i < 10; i++) {
            b.player.x = a.player.x + i * 3;
            burn(1);
        }
        expect(sim.fires).not.toContain(theirs);
        expect(sim.fires).toContain(mine);
    });

    it("makes the crowd bigger and tougher for each player", () => {
        expect(getPartyScale(1)).toEqual({
            crowd: 1,
            hp: 1,
            bossHp: 1,
            damage: 1,
            xp: 1,
            caskets: 1,
        });
        const two = getPartyScale(2);
        expect(two.crowd).toBeGreaterThan(1);
        expect(getPartyScale(4).hp).toBeGreaterThan(two.hp);
        // Bosses keep up with a party's damage (about a player's worth each)
        expect(getPartyScale(4).bossHp).toBeGreaterThanOrEqual(4);
        const solo = createParty(["warrior"]);
        const duo = createParty(["warrior", "wizard"]);
        const goblin = getEnemy("goblin");
        const alone = solo.spawnEnemy(goblin, "normal")!;
        const together = duo.spawnEnemy(goblin, "normal")!;
        expect(together.maxHp).toBeGreaterThan(alone.maxHp);
        expect(together.damage).toBeGreaterThanOrEqual(alone.damage);
        expect(together.damageScale).toBeGreaterThan(alone.damageScale);
        // A bigger crowd's bones are worth a little less each
        expect(together.xp).toBeLessThan(alone.xp);
    });

    it("drops fewer caskets from ordinary kills for a bigger party, as each opens for all", () => {
        // About as many items each as solo: a bigger party's crowd brings more kills
        expect(getPartyScale(2).caskets).toBeCloseTo(0.69, 2);
        expect(getPartyScale(3).caskets).toBeCloseTo(0.53, 2);
        expect(getPartyScale(4).caskets).toBeCloseTo(0.43, 2);
        // The chances a goblin's death rolls, none of them coming up
        const chancesOnKill = (sim: Sim, type: "normal" | "elite"): number[] => {
            const chance = vi.spyOn(sim.rng, "chance").mockReturnValue(false);
            sim["killEnemy"](sim.spawnEnemy(getEnemy("goblin"), type)!);
            const asked = chance.mock.calls.map(([probability]) => probability);
            chance.mockRestore();
            return asked;
        };
        const casketChance = (sim: Sim): number =>
            CASKET_DROP_CHANCE * (1 + sim.stats.luck) * getPartyScale(sim.heroes.length).caskets;
        const solo = createParty(["warrior"]);
        expect(chancesOnKill(solo, "normal")).toContain(casketChance(solo));
        const trio = createParty(["warrior", "wizard", "ranger"]);
        const asked = chancesOnKill(trio, "normal");
        expect(asked).toContain(casketChance(trio));
        expect(asked).not.toContain(casketChance(solo));
        // An elite's casket is left as solo's
        const before = trio.pickups.filter((p) => p.kind === "casket").length;
        chancesOnKill(trio, "elite");
        expect(trio.pickups.filter((p) => p.kind === "casket").length).toBe(before + 1);
    });

    it("has a boss's pools and bullets land on each of the party, and curse just one", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        b.player.x = a.player.x + 6;
        b.player.y = a.player.y;
        const pool = {
            enemyId: "goblin",
            def: { seconds: 20, radius: 1, damage: 5, interval: 1, locId: -1 },
            nextSpread: -1,
            radius: 1,
            damage: 5,
            interval: 50,
            locId: -1,
        };
        sim.pools = [a, b].map((h, i) => ({
            ...pool,
            uid: i,
            x: h.player.x,
            y: h.player.y,
            startTick: 0,
            endTick: 1000,
            nextTick: 0,
        }));
        sim.step();
        expect(a.player.hp).toBeLessThan(a.player.maxHp);
        expect(b.player.hp).toBeLessThan(b.player.maxHp);

        const bullets = sim.bullets;
        sim.bulletSources.push({
            attack: getEnemy("the_nightmare").boss!.attacks[0],
            enemy: sim.spawnEnemy(getEnemy("goblin"), "normal")!,
        });
        sim.pools = [];
        a.player.invulnerable = b.player.invulnerable = 0;
        const before = [a.player.hp, b.player.hp];
        for (const h of [a, b]) {
            bullets.add(h.player.x, h.player.y, 0, 0, 0, 0.3, 4, 10, 0, sim.tick);
        }
        sim.step();
        expect(a.player.hp).toBeLessThan(before[0]);
        expect(b.player.hp).toBeLessThan(before[1]);

        sim.takeEvents();
        sim.as(1, () => sim.applyPlayerEffect({ kind: "curse", attacks: 3 }));
        expect(b.curse).toBeDefined();
        expect(a.curse).toBeUndefined();
        expect(sim.takeEvents().find((e) => e.type === "playerCursed")?.hero).toBe(1);
    });

    it("has the blast once a boss's walkers are in land on the whole party", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        b.player.x = a.player.x + 20;
        const nightmare = getEnemy("the_nightmare");
        const boss = sim.spawnEnemy(nightmare, "boss")!;
        const attack = nightmare.boss!.attacks.find((attack) => attack.summon?.walkTo)!;
        const blast = { attack, enemies: [], absorbed: 2, perAbsorbed: 1 };
        sim.as(0, () => (sim as unknown as Record<string, Function>).stepWalkers(boss, blast));
        expect(a.player.hp).toBeLessThan(a.player.maxHp);
        expect(b.player.hp).toBeLessThan(b.player.maxHp);
    });

    it("scales the crowd down when a player goes, though not all the way", () => {
        const duo = createParty(["warrior", "wizard"]);
        const goblin = getEnemy("goblin");
        const before = duo.spawnEnemy(goblin, "normal")!;
        duo.leave(1);
        const after = duo.spawnEnemy(goblin, "normal")!;
        const solo = createParty(["warrior"]).spawnEnemy(goblin, "normal")!;
        expect(after.maxHp).toBeLessThan(before.maxHp);
        expect(after.maxHp).toBeGreaterThan(solo.maxHp);
    });

    it("tells apart copies that picked different rewards", () => {
        const picks = [0, 1].map((index) => {
            const sim = createParty(["warrior", "wizard"], 4);
            sim.xp = 100;
            sim.step();
            sim.as(0, () => sim.choose(index));
            return sim;
        });
        expect(picks[0].heroes[0].choices).toEqual(picks[1].heroes[0].choices);
        expect(syncHash(picks[0])).not.toBe(syncHash(picks[1]));
    });

    it("plays out the same on every player's copy", () => {
        usePortableMath(true);
        const host = createParty(["warrior", "wizard", "ranger"], 9, 0);
        const guest = createParty(["warrior", "wizard", "ranger"], 9, 2);
        play(host, 90 * TICKS_PER_SECOND);
        play(guest, 90 * TICKS_PER_SECOND);
        expect(host.kills).toBeGreaterThan(0);
        expect(fingerprint(guest)).toBe(fingerprint(host));
        // Results expose every player's contribution on every client's copy.
        for (const hero of host.heroes) {
            expect(guest.as(hero.index, () => guest.getRunStats())).toEqual(
                host.as(hero.index, () => host.getRunStats()),
            );
            expect(guest.heroes[hero.index].casketsOpened).toBe(hero.casketsOpened);
        }
    }, 30000);

    it("plays out the same on every player's copy on hard mode too", () => {
        usePortableMath(true);
        const host = createParty(["warrior", "wizard", "ranger"], 9, 0, true);
        const guest = createParty(["warrior", "wizard", "ranger"], 9, 2, true);
        play(host, 90 * TICKS_PER_SECOND);
        play(guest, 90 * TICKS_PER_SECOND);
        expect(host.hard).toBe(true);
        expect(host.kills).toBeGreaterThan(0);
        expect(fingerprint(guest)).toBe(fingerprint(host));
        // And it's not the same run as one that isn't on hard mode
        const normal = createParty(["warrior", "wizard", "ranger"], 9, 0);
        play(normal, 90 * TICKS_PER_SECOND);
        expect(fingerprint(normal)).not.toBe(fingerprint(host));
    }, 30000);

    it("puts hard mode's numbers on top of the party's", () => {
        const party = getPartyScale(2);
        const scale = getHardScale(getMap("lumbridge"));
        const goblin = getEnemy("goblin");
        const spot = { x: 1040.5, y: 1036.5 };
        const spawn = (characters: string[], hard: boolean) => {
            const sim = createParty(characters, 1, 0, hard);
            // Long enough for the party's experience to be worked out from the crowd
            sim.step();
            return sim.spawnEnemy(goblin, "normal", spot)!;
        };
        const alone = spawn(["warrior"], false);
        const duo = spawn(["warrior", "wizard"], true);
        expect(duo.maxHp / alone.maxHp).toBeCloseTo(party.hp * scale.hp, 0);
        expect(duo.damageScale).toBeCloseTo(alone.damageScale * party.damage * scale.damage);
        expect(duo.xp).toBeCloseTo(alone.xp * party.xp * HARD_XP);
    });
});

describe("co-op boss encounters", () => {
    const characters = ["warrior", "wizard", "ranger", "warrior"];

    function party(players: number, hard: boolean, options: Partial<SimOptions> = {}): Sim {
        const sim = createParty(characters.slice(0, players), 1, 0, hard, options);
        for (const hero of sim.heroes) {
            hero.weapons = [];
            hero.player.invulnerable = 1e6;
        }
        return sim;
    }

    function encounter(sim: Sim, enemyId: string): void {
        const index = sim.map.events.findIndex((event) => event.enemyId === enemyId);
        expect(index).toBeGreaterThanOrEqual(0);
        sim["eventIndex"] = index;
        sim.tick += Math.round((sim.map.events[index].at - sim.mapSeconds) * TICKS_PER_SECOND);
        sim.step();
    }

    it.each([
        [1, false, 1],
        [1, true, 1],
        [2, false, 2],
        [3, false, 2],
        [4, false, 2],
        [2, true, 2],
        [3, true, 3],
        [4, true, 4],
    ] as const)("spawns %i players' bosses with hard=%s as %i copies", (players, hard, count) => {
        const sim = party(players, hard);
        sim.takeEvents();
        encounter(sim, "count_draynor");
        const copies = sim.enemies.filter((enemy) => enemy.def.id === "count_draynor");
        expect(copies).toHaveLength(count);
        // Between them, one boss's hitpoints and experience, and one banner
        const one = sim.spawnEnemy(getEnemy("count_draynor"), "boss")!;
        for (const copy of copies) {
            expect(Math.abs(copy.maxHp - one.maxHp / count)).toBeLessThanOrEqual(1);
            expect(copy.xp).toBeCloseTo(one.xp / count);
            expect(copy.encounter === undefined).toBe(count === 1);
        }
        expect(sim.takeEvents().filter((event) => event.type === "bossSpawned")).toHaveLength(1);
        encounter(sim, "wise_old_man");
        const bosses = sim.enemies.filter((enemy) => enemy.finalBoss);
        expect(bosses).toHaveLength(count);
        for (const boss of bosses.slice(0, -1)) {
            sim.damageEnemy(boss, 1e9, 0, sim.player.x, sim.player.y);
            expect(sim.runOver).toBe(false);
        }
        sim.damageEnemy(bosses.at(-1)!, 1e9, 0, sim.player.x, sim.player.y);
        expect(sim.state).toBe("victory");
    });

    it("counts a boss's copies as one boss killed, when the last of them falls", () => {
        const sim = party(2, false);
        encounter(sim, "count_draynor");
        const copies = sim.enemies.filter((enemy) => enemy.def.id === "count_draynor");
        expect(copies).toHaveLength(2);
        // A hit takes half a boss's hitpoints at most
        const kill = (copy: Enemy) => {
            while (!copy.dead) {
                sim.damageEnemy(copy, 1e9, 0, sim.player.x, sim.player.y);
            }
        };
        kill(copies[0]);
        expect(sim.bossesKilled).toEqual([]);
        expect(sim.bossKills).toEqual([]);
        expect(sim.enemyKills.count_draynor).toBeUndefined();
        kill(copies[1]);
        expect(sim.bossesKilled).toEqual(["count_draynor"]);
        expect(sim.bossKills).toEqual([{ enemyId: "count_draynor", seconds: sim.seconds }]);
        expect(sim.enemyKills.count_draynor).toBe(1);
        expect(sim.kills).toBe(2);
    });

    it("says a disguised boss has appeared once, even with its first copy long gone", () => {
        const sim = party(2, false, { mapId: "halloween" });
        encounter(sim, "the_mimic");
        const caskets = sim.pickups.filter((pickup) => pickup.disguise);
        expect(caskets).toHaveLength(2);
        caskets[0].disguise!.openTick = sim.tick;
        sim.takeEvents();
        sim.step();
        expect(sim.takeEvents().filter((event) => event.type === "bossSpawned")).toHaveLength(1);
        const first = sim.enemies.find((enemy) => enemy.def.id === "the_mimic")!;
        while (!first.dead) {
            sim.damageEnemy(first, 1e9, 0, sim.player.x, sim.player.y);
        }
        // Its corpse is cleared away before the second casket opens
        for (let i = 0; i < 60 * TICKS_PER_SECOND; i++) {
            sim.step();
            if (!sim.enemies.some((enemy) => enemy.def.id === "the_mimic")) {
                break;
            }
        }
        expect(sim.enemies.some((enemy) => enemy.def.id === "the_mimic")).toBe(false);
        caskets[1].disguise!.openTick = sim.tick;
        sim.takeEvents();
        sim.step();
        expect(sim.enemies.filter((enemy) => enemy.def.id === "the_mimic")).toHaveLength(1);
        expect(sim.takeEvents().filter((event) => event.type === "bossSpawned")).toHaveLength(0);
    });

    it.each([false, true])("multiplies Hallowed Night's earlier bosses with hard=%s", (hard) => {
        const sim = party(4, hard, { mapId: "halloween" });
        const count = hard ? 4 : 2;
        encounter(sim, "slash_bash");
        expect(sim.enemies.filter((enemy) => enemy.def.id === "slash_bash")).toHaveLength(count);
        encounter(sim, "the_mimic");
        const caskets = sim.pickups.filter((pickup) => pickup.disguise);
        expect(caskets).toHaveLength(count);
        for (const casket of caskets) {
            casket.disguise!.openTick = sim.tick;
        }
        sim.takeEvents();
        sim.step();
        const mimics = sim.enemies.filter((enemy) => enemy.def.id === "the_mimic");
        expect(mimics).toHaveLength(count);
        // One Mimic's hitpoints between them, and the first to open says so
        const event = sim.map.events.find((event) => event.enemyId === "the_mimic")!;
        const hp = "hp" in event ? event.hp : undefined;
        const one = sim.spawnEnemy(getEnemy("the_mimic"), "boss", undefined, hp)!;
        for (const mimic of mimics) {
            expect(Math.abs(mimic.maxHp - one.maxHp / count)).toBeLessThanOrEqual(1);
        }
        expect(sim.takeEvents().filter((event) => event.type === "bossSpawned")).toHaveLength(1);
    });

    it("spawns each copy by a different player, clear of the others", () => {
        const sim = party(4, true);
        const corners = [
            [1020, 1020],
            [1052, 1020],
            [1020, 1052],
            [1052, 1052],
        ];
        sim.heroes.forEach((hero, i) => {
            hero.player.x = corners[i][0] + 0.5;
            hero.player.y = corners[i][1] + 0.5;
        });
        encounter(sim, "count_draynor");
        const copies = sim.enemies.filter((enemy) => enemy.def.id === "count_draynor");
        expect(copies).toHaveLength(4);
        for (const hero of sim.heroes) {
            const near = copies.filter(
                (copy) => Math.hypot(copy.x - hero.player.x, copy.y - hero.player.y) <= 17,
            );
            expect(near).toHaveLength(1);
        }
        for (const a of copies) {
            for (const b of copies) {
                if (a !== b) {
                    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(4);
                }
            }
        }
    });

    it.each([false, true])("keeps Pest Control's portals one to a spot with hard=%s", (hard) => {
        const sim = party(4, hard, {
            mapId: "pest_control",
            grid: makeGrid(openField(), 2610, 2550),
            spawnX: 2656.5,
            spawnY: 2580.5,
        });
        sim.tick = sim.map.fun!.bosses.firstAt * TICKS_PER_SECOND;
        sim.step();
        const portals = sim.enemies.filter((enemy) => enemy.boss);
        expect(portals).toHaveLength(4);
        expect(new Set(portals.map((portal) => portal.def.id)).size).toBe(4);
        // Each with its full hitpoints
        const one = sim.spawnEnemy(portals[0].def, "boss", { x: 2640.5, y: 2580.5 })!;
        expect(portals[0].maxHp).toBe(one.maxHp);
        expect(portals[0].encounter).toBeUndefined();
    });

    it.each([false, true])("keeps The Nightmare a single group fight with hard=%s", (hard) => {
        const arena = getMap("halloween").bossArena!;
        const sim = party(4, hard, {
            mapId: "halloween",
            grid: makeGrid(openField(), arena.baseX - 10, arena.baseY - 10),
            spawnX: arena.baseX + arena.size / 2,
            spawnY: arena.baseY + arena.size / 2,
        });
        encounter(sim, "the_nightmare");
        expect(sim.intro).toBeDefined();
        sim.tick = sim.intro!.riseTick;
        sim.step();
        expect(sim.enemies.filter((enemy) => enemy.finalBoss)).toHaveLength(1);
        expect(sim.intro!.boss!.def.id).toBe("the_nightmare");
    });

    it("retries a failed group placement without duplicating bosses", () => {
        const sim = party(2, false);
        const placement = vi.spyOn(
            sim as unknown as { findSpawnPoint(): { x: number; y: number } | undefined },
            "findSpawnPoint",
        );
        placement.mockReturnValueOnce({ x: 1052.5, y: 1036.5 }).mockReturnValueOnce(undefined);
        encounter(sim, "count_draynor");
        expect(sim.enemies.some((enemy) => enemy.boss)).toBe(false);
        placement.mockRestore();
        sim.step();
        expect(sim.enemies.filter((enemy) => enemy.def.id === "count_draynor")).toHaveLength(2);
    });

    it.each([false, true])("multiplies recurring bosses and ambushes with hard=%s", (hard) => {
        const sim = party(4, hard, { mapId: "grand_exchange" });
        const count = hard ? 4 : 2;
        sim.tick = sim.map.fun!.bosses.firstAt * TICKS_PER_SECOND;
        sim.step();
        expect(sim.enemies.filter((enemy) => enemy.boss)).toHaveLength(count);
        expect(sim.startRandomEvent(getRandomEvent("highwayman"))).toBe(true);
        expect(sim.enemies.filter((enemy) => enemy.def.id === "highwayman")).toHaveLength(count);
    });

    it.each([false, true])(
        "waits for every final boss before the next endless round with hard=%s",
        (hard) => {
            const sim = party(4, hard, { endless: true });
            encounter(sim, "wise_old_man");
            const bosses = sim.enemies.filter((enemy) => enemy.finalBoss);
            const caskets = () => sim.pickups.filter((pickup) => pickup.kind === "casket");
            for (const boss of bosses.slice(0, -1)) {
                sim.damageEnemy(boss, 1e9, 0, sim.player.x, sim.player.y);
                expect(sim.round).toBe(1);
                // Their loot comes with the last of them
                expect(caskets()).toHaveLength(0);
            }
            sim.damageEnemy(bosses.at(-1)!, 1e9, 0, sim.player.x, sim.player.y);
            expect(sim.round).toBe(2);
            expect(caskets().map((casket) => casket.tier)).toEqual(["master"]);
            encounter(sim, "wise_old_man");
            expect(sim.enemies.filter((enemy) => enemy.finalBoss && !enemy.dead)).toHaveLength(
                hard ? 4 : 2,
            );
        },
    );

    it("spawns the same hard-mode bosses on every player's copy", () => {
        usePortableMath(true);
        try {
            const host = createParty(characters, 9, 0, true);
            const guest = createParty(characters, 9, 3, true);
            encounter(host, "wise_old_man");
            encounter(guest, "wise_old_man");
            expect(syncHash(guest)).toBe(syncHash(host));
            expect(fingerprint(guest)).toBe(fingerprint(host));
        } finally {
            usePortableMath(false);
        }
    });
});

describe("co-op revives given", () => {
    afterEach(() => usePortableMath(false));

    it("counts a revive for who gave it, for the pause menu", () => {
        const sim = createParty(["warrior", "wizard"]);
        const [a, b] = sim.heroes;
        down(sim, b);
        standOver(a, b);
        for (let i = 0; i < REVIVE_SECONDS * TICKS_PER_SECOND; i++) {
            sim.step();
        }
        expect(b.down).toBe(false);
        expect(a.revivesGiven).toBe(1);
        expect(b.revivesGiven).toBe(0);
        expect(b.revived).toBe(1);
    });
});

describe("portable math", () => {
    afterEach(() => usePortableMath(false));

    it("is as good as the browser's", () => {
        usePortableMath(true);
        for (let i = -2000; i <= 2000; i++) {
            const x = i * 0.0731;
            expect(fm.sin(x)).toBeCloseTo(Math.sin(x), 13);
            expect(fm.cos(x)).toBeCloseTo(Math.cos(x), 13);
            const y = (i % 37) - 18.3;
            expect(fm.atan2(y, x)).toBeCloseTo(Math.atan2(y, x), 13);
            expect(fm.hypot(x, y)).toBeCloseTo(Math.hypot(x, y), 12);
        }
        for (let i = -100; i <= 100; i++) {
            expect(fm.acos(i / 100)).toBeCloseTo(Math.acos(i / 100), 7);
        }
        expect(fm.atan2(0, -1)).toBeCloseTo(Math.PI, 15);
        expect(fm.atan2(1, 0)).toBeCloseTo(Math.PI / 2, 15);
        expect(fm.pow(3.3, 4)).toBeCloseTo(3.3 ** 4, 12);
        expect(fm.pow(2, -2)).toBe(0.25);
    });
});

describe("platinum tokens in co-op", () => {
    it("are earned by the party's run and given to each player's own result", () => {
        const copies = [0, 1].map((focus) => createParty(["warrior", "wizard"], 3, focus));
        for (const sim of copies) {
            for (let i = 0; i < 150; i++) {
                const goblin = sim.spawnEnemy(getEnemy("goblin"), "normal", {
                    x: 1040.5,
                    y: 1036.5,
                });
                if (goblin) {
                    sim.damageEnemy(goblin, 1e9, 0, goblin.x, goblin.y);
                }
            }
        }
        const [a, b] = copies.map((sim) => sim.getResult().platinum!);
        expect(a).toBeGreaterThan(0);
        // Each player's copy works out the same, and each records it on their own save
        expect(b).toBe(a);
    });
});

// Ocellus in co-op (docs/design/ocellus.md): one of him with the party's hitpoints, everyone the
// Archivist with an Anchor of their own, on his real map built without the cache
describe("co-op at Ocellus", () => {
    const ocellusDef = () => getEnemy(OCELLUS_ID);
    const attackNamed = (name: string) => ocellusDef().boss!.attacks.find((a) => a.name === name)!;

    function ocellusParty(players = 2, seed = 1): Sim {
        const map = getMap(OCELLUS_ID);
        return new Sim({
            grid: archiveHeartGrid(),
            mapId: OCELLUS_ID,
            characterId: "",
            metaStats: emptyStats(),
            seed,
            spawnX: map.spawn.x,
            spawnY: map.spawn.y,
            party: Array.from({ length: players }, (_, i) => hero(ARCHIVIST_ID, `p${i + 1}`)),
        });
    }

    // Everyone standing still, so many seconds
    function run(sim: Sim, seconds: number): void {
        for (const h of sim.heroes) {
            sim.setInput(h.index, 0, 0);
        }
        const ticks = Math.round(seconds * TICKS_PER_SECOND);
        for (let i = 0; i < ticks && !sim.runOver; i++) {
            sim.step();
        }
    }

    function place(h: Hero, x: number, y: number): void {
        h.player.x = h.player.prevX = x;
        h.player.y = h.player.prevY = y;
    }

    // Nothing of his going after anyone, nothing of theirs hitting him (as Ocellus.test.ts's)
    function quiet(sim: Sim, boss: Enemy): void {
        boss.attackCooldown = 1e9;
        const state = boss.bossState!;
        state.windup = undefined;
        state.chain = undefined;
        state.follow = undefined;
        state.channelEnd = 0;
        sim.hazards = [];
        sim.enemyProjectiles = [];
        sim["stepHazardActor"]();
        if (sim.hazardActor) {
            sim.hazardActor.quiet = true;
            sim.hazardActor.focus = undefined;
        }
    }

    function startFight(sim: Sim): Enemy {
        run(sim, ocellusDef().boss!.intro!.seconds + 0.5);
        const boss = sim.enemies.find((e) => e.def.id === OCELLUS_ID)!;
        quiet(sim, boss);
        for (const h of sim.heroes) {
            h.weapons.length = 0;
        }
        return boss;
    }

    // Down to a phase's threshold and through it, quiet after (through a chase or an arrival at
    // once)
    function toPhase(sim: Sim, boss: Enemy, phase: number): void {
        const until = ocellusDef().boss!.phases!.phases[phase - 2].until!;
        boss.hp = Math.round(boss.maxHp * until) + 1;
        sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
        if (sim.chase) {
            expect(sim.devEndChase()).toBe(true);
        }
        if (sim.arrival) {
            expect(sim.devNextPhase()).toBe(true);
        }
        expect(boss.bossState!.phase!.index).toBe(phase - 1);
        run(sim, (boss.bossState!.phase!.pauseEnd! - sim.tick) / TICKS_PER_SECOND + 0.05);
        quiet(sim, boss);
        sim.projectiles.length = 0;
    }

    // Phase 2 brought to its end, and through his portal into the Rift
    function toRift(sim: Sim, boss: Enemy): NonNullable<Sim["chase"]> {
        toPhase(sim, boss, 2);
        boss.hp = Math.round(boss.maxHp * ocellusDef().boss!.phases!.phases[1].until!) + 1;
        sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
        const chase = sim.chase!;
        run(sim, (chase.runTick - sim.tick) / TICKS_PER_SECOND + 0.02);
        expect(chase.stage).toBe("run");
        chase.debrisNext = Infinity;
        chase.volleyNext = Infinity;
        return chase;
    }

    const tileOf = (sim: Sim, h: Hero) =>
        sim.floor!.index(Math.floor(h.player.x), Math.floor(h.player.y));

    it("is a co-op map: one Ocellus, with the party's hitpoints, and everyone the Archivist", () => {
        const map = getMap(OCELLUS_ID);
        expect(isCoopMap(map)).toBe(true);
        const solo = startFight(ocellusParty(1));
        for (const players of [2, 4]) {
            const sim = ocellusParty(players);
            const boss = startFight(sim);
            expect(sim.enemies.filter((e) => e.def.id === OCELLUS_ID)).toEqual([boss]);
            expect(boss.encounter).toBeUndefined();
            const scale = getPartyScale(players, map.party).bossHp;
            expect(boss.maxHp).toBeCloseTo(solo.maxHp * scale, 0);
            // More than co-op's usual for a boss, as there's no second copy
            expect(scale).toBeGreaterThan(getPartyScale(players).bossHp);
            expect(sim.heroes.map((h) => h.characterId)).toEqual(Array(players).fill(ARCHIVIST_ID));
        }
    });

    it("each player's Anchor is their own: where they stand, holding the floor there, on their own clock", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        const [one, two] = sim.heroes;
        // The second within reach of him, the first far off
        place(two, boss.x + 3, boss.y);
        place(one, boss.x - 12, boss.y);
        expect(sim.as(1, () => sim.useAbility())).toBe(true);
        expect(sim.anchors).toEqual([expect.objectContaining({ hero: 1, x: two.player.x })]);
        expect(sim.anchors[0].bound?.uid).toBe(boss.uid);
        expect(sim.isStunned(boss)).toBe(true);
        expect(sim.floor!.isHeld(tileOf(sim, two), sim.tick)).toBe(true);
        expect(sim.floor!.isHeld(tileOf(sim, one), sim.tick)).toBe(false);
        // Theirs is charging; the first player's is still ready
        expect(sim.as(1, () => sim.abilitySecondsLeft())).toBeGreaterThan(0);
        expect(sim.as(0, () => sim.abilitySecondsLeft())).toBe(0);
        expect(sim.as(0, () => sim.useAbility())).toBe(true);
        expect(sim.anchors.map((a) => a.hero).sort()).toEqual([0, 1]);
        expect(sim.floor!.isHeld(tileOf(sim, one), sim.tick)).toBe(true);
        // A second of theirs takes their first one's place, not the other player's
        two.abilityReadyTick = 0;
        place(two, boss.x + 2, boss.y + 2);
        expect(sim.as(1, () => sim.useAbility())).toBe(true);
        expect(sim.anchors.map((a) => [a.hero, a.x]).sort()).toEqual([
            [0, one.player.x],
            [1, two.player.x],
        ]);
    });

    it("every player moves with the fight, to the Rift and to the Vault, each onto floor that stands", () => {
        for (const players of [2, 4]) {
            const sim = ocellusParty(players);
            // From the start, too
            for (const h of sim.heroes) {
                expect(sim.floor!.isStanding(tileOf(sim, h))).toBe(true);
            }
            startFight(sim);
            // The fight's moves: into the Rift (the chase), then the Vault
            for (const id of ["rift", "vault"]) {
                const p = getMap(OCELLUS_ID).features!.places!.find((p) => p.id === id)!;
                expect(sim.moveToPlace(id)).toBe(true);
                for (const h of sim.heroes) {
                    expect([id, sim.floor!.isStanding(tileOf(sim, h))]).toEqual([id, true]);
                    const away = Math.hypot(h.player.x - p.arrive.x, h.player.y - p.arrive.y);
                    expect(away).toBeLessThan(3);
                }
            }
        }
    });

    it("in the chase, one who falls is down and the rest run on; at the portal they're all taken through, to be revived", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        const chase = toRift(sim, boss);
        const [one, two] = sim.heroes;
        sim.takeEvents();
        // The second player's tile goes under them
        const floor = sim.floor!;
        floor.doom([tileOf(sim, two)], sim.tick, sim.tick + 1, true);
        run(sim, 0.1);
        expect(two.down).toBe(true);
        expect(one.down).toBe(false);
        expect(sim.runOver).toBe(false);
        expect(sim.takeEvents()).toContainEqual(
            expect.objectContaining({ type: "heroDown", hero: 1 }),
        );
        // The first gets to the portal: both are taken on, into the Vault's arrival
        place(one, chase.def.portal.x, chase.def.portal.y + 0.4);
        run(sim, 0.02);
        run(sim, (chase.doneTick - sim.tick) / TICKS_PER_SECOND + 0.01);
        expect(sim.chase).toBeUndefined();
        expect(sim.arrival?.stage).toBe("scene");
        expect(sim.place?.id).toBe("vault");
        expect(Math.hypot(two.player.x - one.player.x, two.player.y - one.player.y)).toBeLessThan(
            3,
        );
        // Brought back by the first standing over them, once they're free to move
        run(sim, sim.arrival!.def.seconds);
        standOver(one, two);
        run(sim, REVIVE_SECONDS + 0.2);
        expect(two.down).toBe(false);
    });

    it("in the chase, the run's lost only once everyone's fallen", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        toRift(sim, boss);
        for (const h of sim.heroes) {
            sim.floor!.doom([tileOf(sim, h)], sim.tick, sim.tick + 1, true);
        }
        run(sim, 0.1);
        expect(sim.runOver).toBe(true);
        expect(sim.endCause).toBe("rift");
    });

    it("everyone's held and untouchable through the arrival, and a second player's Anchor binds him in the Pull", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        const chase = toRift(sim, boss);
        const [one, two] = sim.heroes;
        place(one, chase.def.portal.x, chase.def.portal.y + 0.4);
        run(sim, 0.02);
        run(sim, (chase.doneTick - sim.tick) / TICKS_PER_SECOND + 0.01);
        const arrival = sim.arrival!;
        run(sim, 1);
        for (const h of sim.heroes) {
            expect(h.player.frozen).toBeGreaterThan(0);
            const hp = h.player.hp;
            sim.as(h.index, () => sim["bossHit"](boss.def.id, boss, attackNamed("Earth"), 5));
            expect(h.player.hp).toBe(hp);
        }
        run(sim, (arrival.pullTick - sim.tick) / TICKS_PER_SECOND + 0.02);
        expect(arrival.stage).toBe("pull");
        place(two, boss.x + 3, boss.y);
        two.abilityReadyTick = 0;
        expect(sim.as(1, () => sim.useAbility())).toBe(true);
        expect(arrival.anchored).toBe(true);
        expect(sim.anchors[0].hero).toBe(1);
    });

    it("a second player through a gate comes out of its twin, and the portal's theirs", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        sim.moveToPlace("vault");
        sim["setGates"](true);
        quiet(sim, boss);
        const gate = ARCHIVE_PORTALS[0];
        const two = sim.heroes[1];
        place(two, gate.a.x + gate.a.nx * 0.55, gate.a.y + gate.a.ny * 0.55);
        sim.takeEvents();
        sim.setInput(1, -gate.a.nx, -gate.a.ny);
        sim.step();
        expect(Math.hypot(two.player.x - gate.b.x, two.player.y - gate.b.y)).toBeLessThan(0.95);
        expect(sim.takeEvents()).toContainEqual(
            expect.objectContaining({ type: "portal", hero: 1 }),
        );
        // The first's where they were
        expect(
            Math.hypot(sim.heroes[0].player.x - gate.b.x, sim.heroes[0].player.y - gate.b.y),
        ).toBeGreaterThan(3);
    });

    it("an artefact's the taker's, its boon theirs alone", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        sim.moveToPlace("vault");
        quiet(sim, boss);
        sim.hands = [];
        const chainlinks = sim.artefacts.find((a) => a.def.id === "chainlinks")!;
        const [one, two] = sim.heroes;
        place(two, chainlinks.def.x, chainlinks.def.y);
        run(sim, 0.04);
        expect(chainlinks.state).toBe("taken");
        expect(chainlinks.hero).toBe(1);
        expect(two.artefacts).toEqual([{ id: "chainlinks" }]);
        expect(one.artefacts).toBeUndefined();
        // Their Anchor reaches further; the other's doesn't
        expect(sim.as(1, () => sim.abilityReachOf(boss))).toBeGreaterThan(
            sim.as(0, () => sim.abilityReachOf(boss)),
        );
    });

    it("the Hand hits each player across it, each once an interval", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        const hand = sim.hands[0];
        run(sim, (hand.startTick - sim.tick) / TICKS_PER_SECOND + 0.05);
        // Both on its line ahead of it, out of its notch
        const angle = sim.handAngle(hand) + 0.3;
        const notch = sim.handNotch(hand, sim.tick + 6);
        const r = notch > 7.5 ? 3.5 : 11.5;
        sim.heroes.forEach((h, k) => {
            const along = r + (k === 0 ? 0 : 0.6);
            place(h, hand.x + fm.cos(angle) * along, hand.y + fm.sin(angle) * along);
        });
        const hp = sim.heroes.map((h) => h.player.hp);
        run(sim, 0.2);
        const damage = attackNamed("The Hand").damage;
        expect(sim.heroes.map((h, k) => Math.round(hp[k] - h.player.hp))).toEqual(
            [damage, damage].map((d) =>
                Math.round(d * getPartyScale(2, getMap(OCELLUS_ID).party).damage),
            ),
        );
    });

    it("Unleash takes the quadrant most of the party's on, and waits while anyone's on an island", () => {
        const sim = ocellusParty(3);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        toPhase(sim, boss, 3);
        run(sim, 4);
        quiet(sim, boss);
        sim.hands = [];
        sim.enemies.filter((e) => e !== boss).forEach((e) => (e.dead = true));
        const M = ARCHIVE_HEART_MIDDLE;
        const at = (angle: number, out = 7) => ({
            x: M.x + Math.cos(angle) * out,
            y: M.y + Math.sin(angle) * out,
        });
        const unleash = attackNamed("Unleash");
        const [one, two, three] = sim.heroes;
        // The first (nearest him, the one he's after) on the north-east; the other two on the
        // south-west
        const ne = at(Math.PI / 4);
        const sw = at((-3 * Math.PI) / 4);
        place(one, ne.x, ne.y);
        place(two, sw.x, sw.y);
        place(three, sw.x + 0.5, sw.y);
        boss.x = ne.x + 1;
        boss.y = ne.y;
        expect(sim["attackOpen"](boss, unleash)).toBe(true);
        sim.as(0, () => sim["startBossAttack"](boss, unleash));
        expect(boss.bossState!.windup?.group).toBe("quadrant_sw");
        boss.bossState!.windup = undefined;
        // One of them on an island: not now
        const gate = ARCHIVE_PORTALS[0];
        const island = sim.floor!.layout.groups.get(gate.island!)!;
        const tile = sim.floor!.tileOf(island[Math.floor(island.length / 2)]);
        place(three, tile.x + 0.5, tile.y + 0.5);
        run(sim, 0.04);
        expect(three.island?.group).toBe(gate.island);
        expect(sim.as(0, () => sim["attackOpen"](boss, unleash))).toBe(false);
    });

    it("an island two players are on goes once, on the first one's clock", () => {
        const sim = ocellusParty(2);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        toPhase(sim, boss, 3);
        run(sim, 4);
        quiet(sim, boss);
        sim.hands = [];
        sim.enemies.filter((e) => e !== boss).forEach((e) => (e.dead = true));
        const devours = ocellusDef().boss!.phases!.phases[2].devours!;
        const floor = sim.floor!;
        const name = devours.groups.find((g) =>
            floor.layout.groups.get(g)!.every((i) => !floor.isGone(i, sim.tick)),
        )!;
        const island = floor.layout.groups.get(name)!.filter((i) => floor.isStanding(i));
        const spot = (k: number) => {
            const t = floor.tileOf(island[k]);
            return { x: t.x + 0.5, y: t.y + 0.5 };
        };
        const [one, two] = sim.heroes;
        const a = spot(Math.floor(island.length / 3));
        const b = spot(Math.floor((2 * island.length) / 3));
        const devoured = sim.islandsDevoured;
        place(one, a.x, a.y);
        run(sim, 2);
        place(two, b.x, b.y);
        // Going from the first one's 6 s, not the second's
        run(sim, devours.after - 2 + 0.1);
        expect(sim.islandsDevoured).toBe(devoured + 1);
        expect(two.island).toEqual(one.island);
        run(sim, 3);
        expect(sim.islandsDevoured).toBe(devoured + 1);
    });
});
