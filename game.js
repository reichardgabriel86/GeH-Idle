// Game Defaults and Constants
const PRESTIGE_THRESHOLD = 50000; // Lowered to 50k for testing playability
const TICK_RATE = 100; // Game loop interval in ms

const UPGRADE_TYPES = [
    {
        id: 'clickAmp',
        name: 'Click Amplifier',
        description: 'Increases energy per click.',
        baseCost: 15,
        costMultiplier: 1.5,
        type: 'click', // boosts click
        effect: 1, // +1 energy per click
    },
    {
        id: 'solar',
        name: 'Solar Array',
        description: 'Passively gathers ambient energy.',
        baseCost: 50,
        costMultiplier: 1.15,
        type: 'idle',
        effect: 1, // +1 energy per second
    },
    {
        id: 'plasma',
        name: 'Plasma Reactor',
        description: 'Fuses elements for higher energy yield.',
        baseCost: 500,
        costMultiplier: 1.15,
        type: 'idle',
        effect: 15, // +15 per sec
    },
    {
        id: 'dyson',
        name: 'Dyson Sphere',
        description: 'Harnesses a star\'s total energy output.',
        baseCost: 50000,
        costMultiplier: 1.15,
        type: 'idle',
        effect: 2500, // +2500 per sec
    }
];

const DM_UPGRADE_TYPES = [
    {
        id: 'cosmicInsight',
        name: 'Cosmic Insight',
        description: 'Increases the base global multiplier from each unspent Dark Matter.',
        baseCost: 5,
        costMultiplier: 2.0,
        type: 'multiplier',
        effect: 0.05, 
    },
    {
        id: 'voidHarvester',
        name: 'Void Harvester',
        description: 'Generates massive raw energy from the void.',
        baseCost: 15,
        costMultiplier: 1.5,
        type: 'idle',
        effect: 50000, 
    },
    {
        id: 'singularityClick',
        name: 'Singularity Click',
        description: 'Multiplies your final Click Power by 2x.',
        baseCost: 25,
        costMultiplier: 3.0,
        type: 'clickMulti',
        effect: 2, 
    }
];

// Initial Game State
let state = {
    energy: 0,
    totalEnergyEarned: 0,
    darkMatter: 0,
    upgrades: {
        clickAmp: 0,
        solar: 0,
        plasma: 0,
        dyson: 0
    },
    dmUpgrades: {
        cosmicInsight: 0,
        voidHarvester: 0,
        singularityClick: 0
    },
    timestamp: Date.now()
};

// DOM Elements
const els = {
    energyAmount: document.getElementById('energy-amount'),
    energyRate: document.getElementById('energy-rate'),
    clickPower: document.getElementById('click-power'),
    core: document.getElementById('energy-core'),
    coreOrb: document.querySelector('.core-orb'),
    coreGlow: document.querySelector('.core-glow'),
    buildingsContainer: document.getElementById('buildings-container'),
    upgradesHeader: document.getElementById('upgrades-header'),
    upgradesToggleIcon: document.getElementById('upgrades-toggle-icon'),
    upgradesList: document.getElementById('upgrades-list'),
    dmShopPanel: document.getElementById('dm-shop-panel'),
    dmHeader: document.getElementById('dm-header'),
    dmToggleIcon: document.getElementById('dm-toggle-icon'),
    dmUpgradesList: document.getElementById('dm-upgrades-list'),
    darkMatterContainer: document.getElementById('dark-matter-container'),
    darkMatterAmount: document.getElementById('dark-matter-amount'),
    darkMatterMultiplier: document.getElementById('dark-matter-multiplier'),
    prestigePanel: document.getElementById('prestige-panel'),
    pendingDarkMatter: document.getElementById('pending-dark-matter'),
    btnPrestige: document.getElementById('btn-prestige'),
    btnSave: document.getElementById('btn-save'),
    btnReset: document.getElementById('btn-reset'),
};

// Game Logic
function init() {
    loadGame();
    renderUpgrades();
    renderDMUpgrades();
    renderBuildings();
    updateUI();
    setInterval(gameLoop, TICK_RATE);
    
    // Event Listeners
    els.core.addEventListener('click', handleCoreClick);
    
    // Collapse toggle logic
    if (els.upgradesHeader) {
        els.upgradesHeader.addEventListener('click', () => {
            const isHidden = els.upgradesList.classList.toggle('hidden');
            els.upgradesToggleIcon.textContent = isHidden ? '▶' : '▼';
        });
    }
    if (els.dmHeader) {
        els.dmHeader.addEventListener('click', () => {
            const isHidden = els.dmUpgradesList.classList.toggle('hidden');
            els.dmToggleIcon.textContent = isHidden ? '▶' : '▼';
        });
    }

    els.btnSave.addEventListener('click', () => {
        saveGame();
        els.btnSave.textContent = "Saved!";
        setTimeout(() => els.btnSave.textContent = "Save Game", 2000);
    });
    els.btnReset.addEventListener('click', hardReset);
    els.btnPrestige.addEventListener('click', triggerPrestige);
}

// Variables for double click confirm logic
let prestigeConfirm = false;
let resetConfirm = false;

// Compute derived stats
function getGlobalMultiplier() {
    const defaultDMValue = 0.10;
    const bonusDMValue = (state.dmUpgrades?.cosmicInsight || 0) * (DM_UPGRADE_TYPES.find(u => u.id === 'cosmicInsight').effect);
    const currentDMValue = defaultDMValue + bonusDMValue;
    return 1 + (state.darkMatter * currentDMValue);
}

function getClickPower() {
    const baseClick = 1;
    let upgradeBonus = 0;
    if (state.upgrades.clickAmp) {
        upgradeBonus = state.upgrades.clickAmp * UPGRADE_TYPES.find(u => u.id === 'clickAmp').effect;
    }
    let finalClick = (baseClick + upgradeBonus) * getGlobalMultiplier();
    
    if (state.dmUpgrades?.singularityClick) {
        const singMulti = Math.pow(DM_UPGRADE_TYPES.find(u => u.id === 'singularityClick').effect, state.dmUpgrades.singularityClick);
        finalClick *= singMulti;
    }
    return finalClick;
}

function getIdleEnergyPerSecond() {
    let rawIdle = 0;
    UPGRADE_TYPES.filter(u => u.type === 'idle').forEach(u => {
        rawIdle += (state.upgrades[u.id] || 0) * u.effect;
    });
    
    if (state.dmUpgrades?.voidHarvester) {
        const voidHarvestBonus = state.dmUpgrades.voidHarvester * DM_UPGRADE_TYPES.find(u => u.id === 'voidHarvester').effect;
        rawIdle += voidHarvestBonus;
    }
    return rawIdle * getGlobalMultiplier();
}

function calculateCost(upgradeId) {
    const upgrade = UPGRADE_TYPES.find(u => u.id === upgradeId);
    const count = state.upgrades[upgradeId] || 0;
    return Math.floor(upgrade.baseCost * Math.pow(upgrade.costMultiplier, count));
}

function calculateDMCost(upgradeId) {
    const upgrade = DM_UPGRADE_TYPES.find(u => u.id === upgradeId);
    const count = state.dmUpgrades[upgradeId] || 0;
    return Math.floor(upgrade.baseCost * Math.pow(upgrade.costMultiplier, count));
}

function calculatePendingDarkMatter() {
    if (state.totalEnergyEarned < PRESTIGE_THRESHOLD) return 0;
    // Formula for dark matter based on total energy
    // Square root of (totalEnergy / PRESTIGE_THRESHOLD) to slow down gains infinitely
    return Math.floor(Math.pow(state.totalEnergyEarned / PRESTIGE_THRESHOLD, 0.5));
}

// Actions
function handleCoreClick(e) {
    const power = getClickPower();
    addEnergy(power);
    
    // Floating text effect
    createFloatingText(e.clientX, e.clientY, power);
    updateUI();
}

function addEnergy(amount) {
    state.energy += amount;
    state.totalEnergyEarned += amount;
}

function buyUpgrade(id) {
    const cost = calculateCost(id);
    if (state.energy >= cost) {
        state.energy -= cost;
        state.upgrades[id]++;
        updateUI();
        renderUpgrades(); // Re-render to update cost and button states
        renderBuildings();
    }
}

function buyDMUpgrade(id) {
    const cost = calculateDMCost(id);
    if (state.darkMatter >= cost) {
        state.darkMatter -= cost;
        state.dmUpgrades[id]++;
        updateUI();
        renderUpgrades(); 
        renderDMUpgrades();
    }
}

function triggerPrestige() {
    const pendingDM = calculatePendingDarkMatter();
    if (pendingDM <= 0) return;
    
    if (!prestigeConfirm) {
        prestigeConfirm = true;
        els.btnPrestige.style.borderColor = "red";
        els.btnPrestige.style.color = "red";
        els.btnPrestige.innerHTML = "Click again to confirm Supernova!";
        setTimeout(() => {
            prestigeConfirm = false;
            els.btnPrestige.style.borderColor = "";
            els.btnPrestige.style.color = "";
            updateUI();
        }, 3000);
        return;
    }
    
    prestigeConfirm = false;
    els.btnPrestige.style.borderColor = "";
    els.btnPrestige.style.color = "";
    
    state.darkMatter += pendingDM;
    state.energy = 0;
    state.totalEnergyEarned = 0;
    // Reset upgrades
    for (let key in state.upgrades) {
        state.upgrades[key] = 0;
    }
    state.timestamp = Date.now();
    saveGame();
    renderUpgrades();
    renderBuildings();
    updateUI();
}

// UI
function createFloatingText(x, y, amount) {
    const el = document.createElement('div');
    el.classList.add('floating-text');
    el.textContent = `+${formatNumber(amount)}`;
    
    // Randomize slight offset
    const offsetX = (Math.random() - 0.5) * 40;
    el.style.left = `${x + offsetX}px`;
    el.style.top = `${y}px`;
    
    document.body.appendChild(el);
    
    setTimeout(() => {
        el.remove();
    }, 1000);
}

function formatNumber(num) {
    if (num < 1000) return Math.floor(num).toString();
    const suffixes = ["", "k", "M", "B", "T", "Qa", "Qi"];
    const suffixNum = Math.floor(("" + Math.floor(num)).length / 3);
    let shortValue = parseFloat((suffixNum != 0 ? (num / Math.pow(1000, suffixNum)) : num).toPrecision(3));
    if (shortValue % 1 != 0) {
        shortValue = shortValue.toFixed(1);
    }
    return shortValue + suffixes[suffixNum];
}

function renderBuildings() {
    if (!els.buildingsContainer) return;
    els.buildingsContainer.innerHTML = '';
    
    const types = ['solar', 'plasma', 'dyson'];
    types.forEach(type => {
        const count = state.upgrades[type] || 0;
        if (count > 0) {
            const b = document.createElement('div');
            b.className = `building ${type}`;
            // Added a title so hovering shows the amount!
            b.title = `${count}x ${type}`; 
            els.buildingsContainer.appendChild(b);
        }
    });
}

function renderUpgrades() {
    els.upgradesList.innerHTML = '';
    
    UPGRADE_TYPES.forEach(u => {
        const cost = calculateCost(u.id);
        const count = state.upgrades[u.id];
        const canAfford = state.energy >= cost;
        
        const effectText = u.type === 'click' 
            ? `+${formatNumber(u.effect * getGlobalMultiplier())} per click`
            : `+${formatNumber(u.effect * getGlobalMultiplier())}/sec`;
        
        const item = document.createElement('div');
        item.className = `upgrade-item ${canAfford ? '' : 'disabled'}`;
        
        item.innerHTML = `
            <div class="upgrade-info">
                <div class="upgrade-name">${u.name}</div>
                <div class="upgrade-desc">${u.description}</div>
                <div class="upgrade-stats">Effect: ${effectText}</div>
            </div>
            <div class="upgrade-action">
                <div class="upgrade-count">${count}</div>
                <button class="btn-buy" id="btn-buy-${u.id}" ${canAfford ? '' : 'disabled'}>
                    Cost: ${formatNumber(cost)}
                </button>
            </div>
        `;
        
        els.upgradesList.appendChild(item);
        
        const btn = document.getElementById(`btn-buy-${u.id}`);
        btn.addEventListener('click', () => buyUpgrade(u.id));
    });
}

function renderDMUpgrades() {
    if (!els.dmUpgradesList) return;
    els.dmUpgradesList.innerHTML = '';
    
    DM_UPGRADE_TYPES.forEach(u => {
        const cost = calculateDMCost(u.id);
        const count = state.dmUpgrades[u.id] || 0;
        const canAfford = state.darkMatter >= cost;
        
        // Custom effect texts
        let effectText = "";
        if (u.id === 'cosmicInsight') effectText = `+${Math.round(u.effect * 100)}% base multiplier per DM`;
        else if (u.id === 'voidHarvester') effectText = `+${formatNumber(u.effect * getGlobalMultiplier())}/sec (Flat)`;
        else if (u.id === 'singularityClick') effectText = `x${u.effect} multiplicative click power`;
        
        const item = document.createElement('div');
        item.className = `upgrade-item dm-item ${canAfford ? '' : 'disabled'}`;
        
        item.innerHTML = `
            <div class="upgrade-info">
                <div class="upgrade-name">${u.name}</div>
                <div class="upgrade-desc">${u.description}</div>
                <div class="upgrade-stats">Effect: ${effectText}</div>
            </div>
            <div class="upgrade-action">
                <div class="upgrade-count">${count}</div>
                <button class="btn-buy dm-buy-btn" id="btn-buy-dm-${u.id}" ${canAfford ? '' : 'disabled'}>
                    Cost: ${formatNumber(cost)} DM
                </button>
            </div>
        `;
        
        els.dmUpgradesList.appendChild(item);
        
        const btn = document.getElementById(`btn-buy-dm-${u.id}`);
        btn.addEventListener('click', () => buyDMUpgrade(u.id));
    });
}

function updateUI() {
    els.energyAmount.textContent = formatNumber(state.energy);
    els.energyRate.textContent = formatNumber(getIdleEnergyPerSecond());
    els.clickPower.textContent = formatNumber(getClickPower());
    
    // Update upgrade buttons affordability
    UPGRADE_TYPES.forEach(u => {
        const cost = calculateCost(u.id);
        const canAfford = state.energy >= cost;
        const btn = document.getElementById(`btn-buy-${u.id}`);
        const item = btn?.closest('.upgrade-item');
        if (btn && item) {
            btn.disabled = !canAfford;
            if (canAfford) {
                item.classList.remove('disabled');
            } else {
                item.classList.add('disabled');
            }
        }
    });

    // Dark Matter UI
    if (state.darkMatter > 0 || Object.values(state.dmUpgrades || {}).some(v => v > 0)) {
        els.darkMatterContainer.classList.remove('hidden');
        els.darkMatterAmount.textContent = formatNumber(state.darkMatter);
        
        const currentDMValue = 0.10 + ((state.dmUpgrades?.cosmicInsight || 0) * 0.05);
        els.darkMatterMultiplier.textContent = (state.darkMatter * currentDMValue * 100).toFixed(0);
        
        els.dmShopPanel.classList.remove('hidden');
        
        // Evolve core visually
        els.coreOrb.classList.add('empowered');
        els.coreGlow.classList.add('empowered');
    } else {
        els.darkMatterContainer.classList.add('hidden');
        els.dmShopPanel.classList.add('hidden');
        els.coreOrb.classList.remove('empowered');
        els.coreGlow.classList.remove('empowered');
    }

    // Update affordability for DM upgrades
    DM_UPGRADE_TYPES.forEach(u => {
        const cost = calculateDMCost(u.id);
        const canAfford = state.darkMatter >= cost;
        const btn = document.getElementById(`btn-buy-dm-${u.id}`);
        const item = btn?.closest('.dm-item');
        if (btn && item) {
            btn.disabled = !canAfford;
            if (canAfford) {
                item.classList.remove('disabled');
            } else {
                item.classList.add('disabled');
            }
        }
    });

    // Prestige UI
    const pendingDM = calculatePendingDarkMatter();
    if (pendingDM > 0 || state.totalEnergyEarned >= PRESTIGE_THRESHOLD) {
        els.prestigePanel.classList.remove('hidden');
        if (!prestigeConfirm) {
            els.btnPrestige.innerHTML = `Initiate Supernova (Gain <span id="pending-dark-matter">${pendingDM}</span> Dark Matter)`;
        }
    } else {
        els.prestigePanel.classList.add('hidden');
    }
}

// Game Loop
function gameLoop() {
    const now = Date.now();
    const dt = (now - state.timestamp) / 1000; // delta time in seconds
    state.timestamp = now;
    
    // Cap offline progress at 24 hours to prevent extreme runaway when opening the game after a long time
    const activeDt = Math.min(dt, 86400); 
    
    const idleEnergy = getIdleEnergyPerSecond() * activeDt;
    if (idleEnergy > 0) {
        addEnergy(idleEnergy);
    }
    
    updateUI();
}

// Save/Load System
function saveGame() {
    state.timestamp = Date.now();
    localStorage.setItem('galacticIdleSave', JSON.stringify(state));
}

function loadGame() {
    const saved = localStorage.getItem('galacticIdleSave');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            state = { ...state, ...parsed };
            // Ensure schema validity
            if (!state.upgrades) state.upgrades = { clickAmp: 0, solar: 0, plasma: 0, dyson: 0 };
            if (!state.dmUpgrades) state.dmUpgrades = { cosmicInsight: 0, voidHarvester: 0, singularityClick: 0 };
        } catch (e) {
            console.error('Failed to load save', e);
        }
    }
}

function hardReset() {
    if (!resetConfirm) {
        resetConfirm = true;
        const originalText = els.btnReset.textContent;
        els.btnReset.textContent = "Click again to WIPE SAVE";
        setTimeout(() => {
            resetConfirm = false;
            els.btnReset.textContent = originalText;
        }, 3000);
        return;
    }
    
    localStorage.removeItem('galacticIdleSave');
    location.reload();
}

// Start auto-save
setInterval(saveGame, 10000); // Save every 10 seconds

// Boot
init();
