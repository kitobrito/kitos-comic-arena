'use strict';

(() => {
    function* queuedSkills(actions, canContinue = () => true) {
        for (let position = 0; position < actions.length && canContinue(); position += 1) {
            const action = actions[position];
            const actorSlot = Number.parseInt(action?.actorSlot, 10);
            if (Number.isInteger(actorSlot) && actorSlot >= 0) yield { action, actorSlot };
        }
    }

    function resolveBattleTurnEnd({ canEnd, afterSkills, ongoingEffects, afterEffects }, turn) {
        if (canEnd && !canEnd(turn)) return;
        afterSkills(turn);
        ongoingEffects(turn);
        afterEffects(turn);
    }

    function resolveBattleTurn({ prepare, resolveSkills, turnEnd }) {
        const turn = prepare();
        if (turn === null) return false;
        resolveSkills(turn);
        resolveBattleTurnEnd(turnEnd, turn);
        return true;
    }

    function resolveSkillEffects(effects, { materialize = effect => effect, canApply = () => true, apply }) {
        effects.forEach(rawEffect => {
            const effect = materialize(rawEffect);
            if (effect && canApply(effect)) apply(effect, rawEffect);
        });
    }

    function recordCommittedCast(state, { skill, historyEntry, move }) {
        if (historyEntry) {
            state.history.push(historyEntry);
            state.lastCast = { index: historyEntry.index, move, skill };
        } else if (skill?.id) {
            const uses = state.skillUses && typeof state.skillUses === 'object' ? state.skillUses : {};
            uses[skill.id] = (Number(uses[skill.id]) || 0) + 1;
            state.skillUses = uses;
        }
    }

    function resolveCastEffects({ effects, schedule, beforeEffects, afterEffects, materialize, canApply, apply }) {
        const run = () => {
            beforeEffects?.();
            resolveSkillEffects(effects, { materialize, canApply, apply });
            afterEffects?.();
        };
        if (schedule) schedule(run);
        else run();
    }

    function resolveSkillReplacement(base, replacementFor, keyOf) {
        if (!base) return base;
        if (!keyOf) return replacementFor(base) ?? base;
        const seen = new Set();
        let skill = base;
        for (let key = keyOf(skill); key && !seen.has(key); key = keyOf(skill)) {
            seen.add(key);
            const replacement = replacementFor(skill);
            if (!replacement) break;
            skill = replacement;
        }
        return skill;
    }

    function buildSkillReplacementMap(activeStatuses) {
        const map = {};
        const statuses = Array.isArray(activeStatuses) ? activeStatuses : [];
        statuses.forEach((status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return;
            const byRemaining = status?.metadata?.skillReplacementsByRemainingTurns;
            const replacementsFromRemaining =
                byRemaining && typeof byRemaining === 'object'
                    ? byRemaining[String(remaining)] || byRemaining[remaining]
                    : null;
            const replacements =
                replacementsFromRemaining && typeof replacementsFromRemaining === 'object'
                    ? replacementsFromRemaining
                    : status?.metadata?.skillReplacements;
            if (!replacements || typeof replacements !== 'object') return;
            const requiredSourceSkillId =
                typeof status?.metadata?.skillReplacementsRequireSourceSkillId === 'string'
                    ? status.metadata.skillReplacementsRequireSourceSkillId
                    : '';
            if (requiredSourceSkillId && status?.sourceSkillId !== requiredSourceSkillId) return;
            Object.entries(replacements).forEach(([fromId, toId]) => {
                if (!fromId || !toId) return;
                map[fromId] = toId;
            });
        });
        return map;
    }

    function resolveCatalogSkill(base, catalog, replacements, statuses) {
        if (!base) return null;
        const evolved = (Array.isArray(statuses) ? statuses : []).some(status =>
            (Number(status?.remainingTurns) || 0) > 0 && Boolean(status?.metadata?.useEvolvedSkills));
        const initial = evolved && base.evolvesTo ? base.evolvesTo : base;
        const skills = Array.isArray(catalog) ? catalog : [];
        return resolveSkillReplacement(initial, skill => {
            const id = replacements[skill.id];
            return id ? skills.find(candidate => candidate?.id === id) : undefined;
        }, skill => skill.id);
    }

    function createTargetedEffectAction(handlers) {
        return effects => (battle, actor, target) => resolveSkillEffects(effects, {
            canApply: effect => !effect.when || effect.when(battle, actor, target),
            apply: effect => {
                const recipients = effect.scope === 'self' ? [actor] : Array.isArray(target) ? target : [target];
                for (const recipient of recipients) handlers[effect.type](battle, actor, recipient, effect, target);
            },
        });
    }

    function resolveReactiveDefense({ trigger, consume, cancels }) {
        if (trigger() === false) return false;
        consume?.();
        return Boolean(cancels);
    }

    function absorbDamage(damage, points) {
        const absorbed = Math.min(Math.max(0, damage), points);
        return { absorbed, remainingDamage: damage - absorbed, remainingPoints: points - absorbed };
    }

    function applyResolvedDamage(unit, damage, minimumHp = 0) {
        const before = Math.max(0, Number(unit.hp) || 0);
        const unprotectedHp = before - damage;
        unit.hp = Math.max(minimumHp, unprotectedHp);
        return {
            hpLost: Math.max(0, before - unit.hp),
            preventedDefeat: damage > 0 && before > minimumHp && Math.max(0, unprotectedHp) < minimumHp,
        };
    }

    function applyResolvedHealing(unit, healing, hpCap = 100) {
        const before = Number(unit.hp) || 0;
        unit.hp = Math.min(hpCap, before + healing);
        return Math.max(0, unit.hp - before);
    }

    function selectSkillTargets({ type, actorSlot, allies, enemies, deadAllies = () => [] }) {
        const otherAllies = () => allies(true).filter(target => target.slot !== actorSlot);
        switch (type) {
            case 'dead-ally-first':
            case 'dead-ally-lowest-slot':
                return { mode: 'single', targets: deadAllies() };
            case 'single-ally-or-dead-ally':
                return { mode: 'single', targets: [...otherAllies(), ...deadAllies().filter(target => target.slot !== actorSlot)] };
            case 'single-enemy-or-ally':
                return { mode: 'single', targets: [...otherAllies(), ...enemies()] };
            case 'single-enemy':
                return { mode: 'single', targets: enemies() };
            case 'all-enemy':
            case 'random-enemy':
                return { mode: 'all', targets: enemies() };
            case 'self':
                return { mode: 'self', targets: allies(true).filter(target => target.slot === actorSlot) };
            case 'single-ally':
                return { mode: 'single', targets: otherAllies() };
            case 'self-or-single-ally':
                return { mode: 'single', targets: allies(true) };
            case 'all-allies':
                return { mode: 'all', targets: allies(true) };
            case 'single-character':
                return { mode: 'single', targets: [...allies(false), ...enemies()] };
            default:
                return { mode: 'unknown', targets: [] };
        }
    }

    const tickCooldown = (remaining, turns = 1) => Math.max(0, remaining - turns);
    const startCooldown = (turns) => Math.max(0, turns) + 1;

    function commitCastCooldown(cooldowns, slot, turns, { currentTurn = 0, turnStep = 1, extend = false } = {}) {
        const next = currentTurn + turnStep * startCooldown(turns);
        cooldowns[slot] = extend ? Math.max(0, Number(cooldowns[slot]) || 0, next) : next;
    }
    const normalizeClass = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
    const hasSkillClass = (classes = [], name = '') =>
        Array.isArray(classes) && typeof name === 'string' &&
        classes.some(value => typeof value === 'string' && normalizeClass(value) === normalizeClass(name));

    function skillInterruptionRules({ classes, cannotBeCountered, cannotBeReflected }) {
        return {
            counterable: !cannotBeCountered && !hasSkillClass(classes, 'uncounterable'),
            reflectable: !cannotBeReflected && !hasSkillClass(classes, 'unreflectable'),
        };
    }

    function skillMatchesReflectRule({ statusMetadata = {}, skillClasses = [], skillIsHarmful = false }) {
        if (!statusMetadata || typeof statusMetadata !== 'object') return false;
        if (statusMetadata.reflectOnlyHarmfulSkills && !skillIsHarmful) return false;
        const allowed = statusMetadata.reflectOnlySkillClasses;
        if (Array.isArray(allowed) && allowed.length && !allowed.some(name => hasSkillClass(skillClasses, name))) return false;
        const excluded = statusMetadata.reflectExcludeSkillClasses;
        return !Array.isArray(excluded) || !excluded.some(name => hasSkillClass(skillClasses, name));
    }

    function resolveCastRecipients(recipients, { eligible, accepts, beforeRedirect, redirect }) {
        let targets = Array.isArray(recipients) ? recipients : [];
        if (eligible) targets = targets.filter(eligible);
        if (accepts) targets = targets.filter(accepts);
        if (beforeRedirect) beforeRedirect(targets);
        return redirect ? targets.map(redirect) : targets;
    }

    function selectReflectedTarget(candidates, fallback, random) {
        return candidates.length ? candidates[Math.floor(random() * candidates.length)] : fallback;
    }

    function skillClassIsBlocked(classes, blockedClasses, { allowNegation = false } = {}) {
        const skillClasses = new Set(classes.map(normalizeClass).filter(Boolean));
        return Array.from(blockedClasses, normalizeClass).some(blocked => {
            if (!blocked) return false;
            if (allowNegation && blocked === 'all') return true;
            if (allowNegation && blocked.startsWith('non-')) return !skillClasses.has(blocked.slice(4));
            return skillClasses.has(blocked);
        });
    }
    const resolution = {
        queuedSkills, resolveBattleTurn, resolveBattleTurnEnd, resolveSkillEffects, resolveCastEffects, recordCommittedCast, resolveReactiveDefense, createTargetedEffectAction, resolveSkillReplacement, buildSkillReplacementMap, resolveCatalogSkill, absorbDamage, applyResolvedDamage, applyResolvedHealing, selectSkillTargets,
        tickCooldown, startCooldown, commitCastCooldown, skillClassIsBlocked,
        skillInterruptionRules, skillMatchesReflectRule, resolveCastRecipients, selectReflectedTarget,
    };
    if (typeof module === 'object' && module.exports) module.exports = resolution;
    else globalThis.BattleResolution = resolution;
})();
