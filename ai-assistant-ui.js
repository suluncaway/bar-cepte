(() => {
    'use strict';
    const API_URL = 'https://bar-cepte-webhook.onrender.com/api/ai-assistant';
    const $ = id => document.getElementById(id);
    const messages = [];
    let busy = false;
    const HISTORY_CHARS = 1500; // the server rejects a history entry longer than this
    const isEn = () => window.currentLang === 'en';
    const t = (tr, en) => isEn() ? en : tr;
    // [selector, Turkish, English] for the panel's static text; buttons keep their icon.
    const PANEL_TEXT = [
        ['#ai-assistant-title', 'AI Barmen', 'AI Bartender'],
        ['.ai-assistant-heading p', 'Barını tanıyan, tarif geliştiren kişisel miksoloji asistanın.', 'Your personal mixology assistant: it knows your bar and develops recipes.'],
        ['.ai-status', ' Hazır', ' Ready'],
        ['.ai-context-strip span:first-child', ' malzeme barında', ' ingredients in your bar'],
        ['.ai-context-strip span:last-child', 'Tariflerini ve tercihlerini dikkate alır', 'Takes your bar and recipes into account'],
        ['#ai-chat-messages .ai-message:first-child .ai-message-bubble', 'Merhaba! Barındaki malzemeleri kullanarak tarif önerebilir, yeni kokteyller tasarlayabilir veya mevcut tarifleri geliştirebilirim. Ne hazırlamak istersin?', 'Hi! I can suggest recipes from the ingredients in your bar, design new cocktails or improve existing ones. What would you like to make?'],
        ['label[for="ai-chat-input"]', "AI Barmen'e mesaj yaz", 'Write a message to the AI Bartender'],
        ['.ai-assistant-footnote span:first-child', '18+ · Sorumlu tüketim', '18+ · Drink responsibly'],
        ['.ai-assistant-footnote span:last-child', 'AI yanıtları tahmin içerebilir. Ölçüleri kontrol et.', 'AI answers can be wrong. Check the measures.']
    ];
    const PROMPTS = [
        [[' Barımla ne yapabilirim?', 'Barımdaki malzemelerle hemen yapabileceğim 3 tarif öner.'], [' What can I make?', 'Suggest 3 recipes I can make right now with the ingredients in my bar.']],
        [[' Bana özel tarif oluştur', 'Tatlı ve ferah, dengeli bir kokteyl tasarla.'], [' Create a recipe for me', 'Design a balanced cocktail that is sweet and refreshing.']],
        [['↗ Malzeme alternatifi bul', 'Klasik bir kokteyl için elimdeki malzemelerle en iyi alternatifleri öner.'], ['↗ Find a substitute', 'Suggest the best substitutes for a classic cocktail using the ingredients I have.']]
    ];

    function setText(el, text) {
        if (el) el.lastChild.textContent = text; // the last node is the label; icons and counters come before it
    }

    function applyLanguage() {
        const panel = $('ai-assistant-panel');
        if (!panel) return;
        PANEL_TEXT.forEach(([selector, tr, en]) => setText(panel.querySelector(selector), t(tr, en)));
        panel.querySelectorAll('[data-ai-prompt]').forEach((button, i) => {
            const [label, prompt] = PROMPTS[i][isEn() ? 1 : 0];
            setText(button, label);
            button.setAttribute('data-ai-prompt', prompt);
        });
        const input = $('ai-chat-input');
        if (input) input.placeholder = t('Örn. ekşi, ferah, cinli…', 'E.g. sour, fresh, with gin…');
        $('ai-chat-send')?.setAttribute('aria-label', t('Mesajı gönder', 'Send message'));
    }

    function addMessage(role, text, typing = false) {
        const host = $('ai-chat-messages');
        if (!host) return null;
        const row = document.createElement('div');
        row.className = 'ai-message ' + (role === 'user' ? 'ai-message-user' : 'ai-message-assistant');
        const avatar = document.createElement('span');
        avatar.className = 'ai-message-avatar';
        avatar.innerHTML = role === 'user' ? '●' : '<i class="bci bci-sparkle" aria-hidden="true"></i>';
        const bubble = document.createElement('div');
        bubble.className = 'ai-message-bubble' + (typing ? ' ai-typing' : '');
        bubble.textContent = text;
        row.append(avatar, bubble);
        host.appendChild(row);
        host.scrollTop = host.scrollHeight;
        return row;
    }

    function addRecipeCards(recipes) {
        const host = $('ai-recipe-results');
        if (!host) return;
        host.replaceChildren();
        (recipes || []).forEach(recipe => {
            const card = document.createElement('article');
            card.className = 'ai-recipe-card';
            const title = document.createElement('h3');
            title.textContent = recipe.name;
            const desc = document.createElement('p');
            desc.textContent = recipe.description || '';
            const meta = document.createElement('p');
            meta.textContent = [recipe.alcoholic ? t('Alkollü', 'Alcoholic') : t('Alkolsüz', 'Non-alcoholic'), recipe.glass, recipe.taste].join(' · ');
            const ingredientTitle = document.createElement('p');
            ingredientTitle.textContent = t('Malzemeler', 'Ingredients');
            ingredientTitle.className = 'ai-recipe-label';
            const ingredients = document.createElement('ul');
            const missing = [];
            (recipe.ingredients || []).forEach(item => {
                const li = document.createElement('li');
                li.textContent = (item.amount ? item.amount + ' ' : '') + item.name + (item.available ? '' : t(' · Eksik', ' · Missing'));
                if (!item.available) {
                    li.className = 'ai-missing';
                    missing.push(item.name);
                }
                ingredients.appendChild(li);
            });
            const stepsTitle = document.createElement('p');
            stepsTitle.textContent = t('Hazırlanışı', 'Method');
            stepsTitle.className = 'ai-recipe-label';
            const steps = document.createElement('ol');
            (recipe.instructions || []).forEach(step => {
                const li = document.createElement('li');
                li.textContent = step;
                steps.appendChild(li);
            });
            const actions = document.createElement('div');
            actions.className = 'ai-recipe-actions';
            const save = document.createElement('button');
            save.type = 'button';
            save.textContent = t('＋ Tariflerime kaydet', '＋ Save to my recipes');
            save.addEventListener('click', () => {
                const ok = window.BarAIAddRecipe?.(recipe);
                save.textContent = ok ? t('Tariflerime eklendi', 'Saved to my recipes') : t('Kaydedilemedi', 'Could not save');
                save.disabled = true;
            });
            actions.appendChild(save);
            if (missing.length) {
                const shop = document.createElement('button');
                shop.type = 'button';
                shop.textContent = t('Eksikleri alışverişe ekle', 'Add missing to shopping list');
                shop.addEventListener('click', () => {
                    const ok = window.BarAIAddMissingToShopping?.(missing);
                    shop.textContent = ok ? t('Listeye eklendi', 'Added to the list') : t('Eklenemedi', 'Could not add');
                    shop.disabled = true;
                });
                actions.appendChild(shop);
            }
            card.append(title, desc, meta, ingredientTitle, ingredients, stepsTitle, steps, actions);
            host.appendChild(card);
        });
    }

    function updateInventoryCount() {
        const context = window.BarAIContext?.() || { inventory: [] };
        const count = $('ai-inventory-count');
        if (count) count.textContent = String(context.inventory.length);
    }

    async function sendMessage(text) {
        const message = String(text || '').trim();
        if (!message || busy) return;
        const input = $('ai-chat-input');
        if (input) input.value = '';
        addMessage('user', message);
        const context = window.BarAIContext?.() || { inventory: [], recipes: [], language: 'tr', unit: 'cl' };
        const typing = addMessage('assistant', t('Barını ve tarif arşivini inceliyorum…', 'Looking through your bar and the recipe archive…'), true);
        const send = $('ai-chat-send');
        busy = true;
        if (send) send.disabled = true;
        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message,
                    ingredients: context.inventory,
                    recipes: context.recipes,
                    history: messages.slice(-8),
                    language: context.language,
                    unit: context.unit,
                    preferences: ''
                })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.success) throw new Error((!isEn() && result.reason) || t('Asistana şu anda ulaşılamıyor.', 'The assistant is not available right now. Please try again later.'));
            typing?.remove();
            const answer = String(result.message || '').trim() || t('Yanıt oluşturulamadı.', 'No answer was produced.');
            addMessage('assistant', answer);
            messages.push({ role: 'user', content: message }, { role: 'assistant', content: answer.slice(0, HISTORY_CHARS).trim() });
            while (messages.length > 8) messages.shift();
            addRecipeCards(result.recipes || []);
        } catch (error) {
            typing?.remove();
            addMessage('assistant', error instanceof TypeError || !(error instanceof Error) ? t('Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.', 'Could not connect. Check your internet connection and try again.') : error.message);
        } finally {
            busy = false;
            if (send) send.disabled = false;
            input?.focus();
        }
    }

    function init() {
        const tab = $('tab-ai');
        tab?.addEventListener('click', () => window.switchTab ? window.switchTab('ai') : document.getElementById('ai-assistant-panel')?.classList.remove('hidden'));
        $('ai-chat-form')?.addEventListener('submit', event => {
            event.preventDefault();
            sendMessage($('ai-chat-input')?.value);
        });
        document.querySelectorAll('[data-ai-prompt]').forEach(button => {
            button.addEventListener('click', () => sendMessage(button.getAttribute('data-ai-prompt')));
        });
        $('ai-chat-input')?.addEventListener('keydown', event => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                $('ai-chat-form')?.requestSubmit();
            }
        });
        updateInventoryCount();
        applyLanguage();
    }

    window.BarAI = { onOpen: updateInventoryCount, sendMessage, applyLanguage };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
