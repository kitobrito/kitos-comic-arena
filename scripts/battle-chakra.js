'use strict';

(() => {
    function projectChakraExchange({ pool, types, to, cost, assignments }) {
        const projectedPool = { ...pool };
        if (assignments) {
            for (const type of types) {
                projectedPool[type] = Math.max(0, (Number(projectedPool[type]) || 0) - (assignments[type] || 0));
            }
        } else {
            const spendType = types.find(type => (Number(projectedPool[type]) || 0) >= cost);
            if (!spendType) return null;
            projectedPool[spendType] = Math.max(0, (Number(projectedPool[spendType]) || 0) - cost);
        }
        projectedPool[to] = (Number(projectedPool[to]) || 0) + 1;
        return projectedPool;
    }

    function reserveSkillChakra(pool, types, reservedSpecific, requiredRandom) {
        if (types.some(type => (pool[type] || 0) < (reservedSpecific[type] || 0))) {
            throw new Error('Not enough chakra.');
        }
        const totalAfterReservation = types.reduce((sum, type) =>
            sum + (pool[type] || 0) - (reservedSpecific[type] || 0), 0);
        if (totalAfterReservation < requiredRandom) throw new Error('Not enough chakra for random cost.');
        for (const type of types) pool[type] = (pool[type] || 0) - (reservedSpecific[type] || 0);
    }

    function refundReservedChakra(pool, { reservedSpecific, requiredRandom }, randomAssignments) {
        for (const [type, value] of Object.entries(reservedSpecific ?? {})) {
            const amount = Number(value) || 0;
            if (amount > 0) pool[type] = (Number(pool[type]) || 0) + amount;
        }
        let remaining = Math.max(0, Number(requiredRandom) || 0);
        if (!randomAssignments || typeof randomAssignments !== 'object') return;
        for (const type of Object.keys(randomAssignments)) {
            if (remaining <= 0) break;
            const available = Math.max(0, Number(randomAssignments[type]) || 0);
            const amount = Math.min(available, remaining);
            if (!amount) continue;
            randomAssignments[type] = available - amount;
            pool[type] = (Number(pool[type]) || 0) + amount;
            remaining -= amount;
        }
    }

    function adjustRandomChakra(pool, assignments, remaining, type, delta) {
        if (delta === 1) {
            if (remaining <= 0) throw new Error('No unresolved random chakra.');
            if ((pool[type] || 0) <= 0) throw new Error('Not enough chakra.');
        } else if (delta !== -1) {
            throw new Error('Invalid delta.');
        } else if ((assignments[type] || 0) <= 0) {
            throw new Error('No assigned chakra to remove.');
        }
        pool[type] = (pool[type] || 0) - delta;
        assignments[type] = (assignments[type] || 0) + delta;
        return remaining - delta;
    }

    function projectRandomChakra(pool, types, required, assignments) {
        if (!assignments || typeof assignments !== 'object' || Array.isArray(assignments) ||
            Object.keys(assignments).some(type => !types.includes(type))) return null;
        const available = { ...pool };
        let remaining = required;
        for (const type of types) {
            const count = assignments[type] ?? 0;
            if (!Number.isInteger(count) || count < 0 || count > available[type] || count > remaining) return null;
            available[type] -= count;
            remaining -= count;
        }
        return { pool: available, remaining };
    }

    function renderRandomAssignments({ available, assigned }, pool, assignments) {
        for (const [type, element] of Object.entries(available)) element.textContent = String(pool[type] || 0);
        for (const [type, element] of Object.entries(assigned)) element.textContent = String(assignments[type] || 0);
    }

    function renderChakraCounts(counts, pool) {
        let total = 0;
        for (const [type, amount] of Object.entries(pool)) {
            total += amount || 0;
            if (counts[type]) counts[type].textContent = `x ${amount || 0}`;
        }
        if (counts.total) counts.total.textContent = `x ${total}`;
    }

    const battleChakra = { renderRandomAssignments, renderChakraCounts, projectChakraExchange, reserveSkillChakra, refundReservedChakra, adjustRandomChakra, projectRandomChakra };
    if (typeof module === 'object' && module.exports) module.exports = battleChakra;
    else globalThis.BattleChakra = battleChakra;
})();
