// static/scripts.js — финальная версия с исправлениями

// Глобальные переменные
let currentUser = null;
let currentTab = 'hab';
let myRecipes = [];
let publishedRecipes = [];
let editingRecipeId = null;
let filterMyPublished = false;
let deferredPrompt; // для PWA

// DOM элементы
const authScreen = document.getElementById('auth-screen');
const mainApp = document.getElementById('main-app');
const contentArea = document.getElementById('content-area');
const navItems = document.querySelectorAll('.nav-item');
const findMyBtn = document.getElementById('find-my-recipes');

// При загрузке
window.onload = async () => {
    await checkAuth();
    setupAuthTabs();
    setupPWA();
};

// Проверка сессии
async function checkAuth() {
    const res = await fetch('/api/me');
    if (res.ok) {
        currentUser = await res.json();
        authScreen.style.display = 'none';
        mainApp.style.display = 'flex';
        loadTab(currentTab);
    } else {
        authScreen.style.display = 'flex';
        mainApp.style.display = 'none';
    }
}

// Настройка переключения вкладок авторизации
function setupAuthTabs() {
    const tabs = document.querySelectorAll('.auth-tab');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            if (tab.dataset.tab === 'login') {
                loginForm.style.display = 'flex';
                registerForm.style.display = 'none';
            } else {
                loginForm.style.display = 'none';
                registerForm.style.display = 'flex';
            }
        });
    });

    document.getElementById('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const formData = new FormData();
        formData.append('email', email);
        formData.append('password', password);
        const res = await fetch('/api/login', { method: 'POST', body: formData });
        if (res.ok) {
            await checkAuth();
        } else {
            alert('Ошибка входа');
        }
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        const fullName = document.getElementById('register-fullname').value;
        const profilePic = document.getElementById('register-pic').files[0];

        const formData = new FormData();
        formData.append('email', email);
        formData.append('password', password);
        formData.append('full_name', fullName);
        if (profilePic) formData.append('profile_picture', profilePic);

        const res = await fetch('/api/register', { method: 'POST', body: formData });
        if (res.ok) {
            const loginData = new FormData();
            loginData.append('email', email);
            loginData.append('password', password);
            const loginRes = await fetch('/api/login', { method: 'POST', body: loginData });
            if (loginRes.ok) {
                await checkAuth();
            } else {
                alert('Регистрация прошла, но войти не удалось. Попробуйте войти вручную.');
                document.querySelector('[data-tab="login"]').click();
            }
        } else {
            const err = await res.json();
            alert('Ошибка: ' + (err.detail || 'неизвестная ошибка'));
        }
    });
}

// Переключение вкладок приложения
navItems.forEach(item => {
    item.addEventListener('click', () => {
        navItems.forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        currentTab = item.dataset.tab;
        filterMyPublished = false;
        findMyBtn.style.display = currentTab === 'hab' ? 'block' : 'none';
        findMyBtn.innerText = '🔍 Мои рецепты';
        loadTab(currentTab);
    });
});

async function loadTab(tab) {
    if (tab === 'hab') {
        await loadPublishedRecipes();
    } else if (tab === 'my') {
        await loadMyRecipes();
    } else if (tab === 'profile') {
        await loadProfile();
    }
}

// --- РецептХаб ---
async function loadPublishedRecipes() {
    const res = await fetch('/api/recipes/published');
    const recipes = await res.json();
    publishedRecipes = recipes;
    renderPublishedRecipes();
}

function renderPublishedRecipes() {
    let html = '<div class="recipes-grid">';
    const filtered = filterMyPublished ? publishedRecipes.filter(r => r.user_id === currentUser.id) : publishedRecipes;
    filtered.forEach(r => {
        const isMine = r.user_id === currentUser.id;
        const borderClass = isMine ? 'my-recipe' : 'other-recipe';
        const likedClass = r.liked_by_me ? '❤️' : '🤍';
        html += `
            <div class="recipe-card ${borderClass}" data-recipe-id="${r.id}" onclick="viewRecipe(${r.id})">
                ${r.image_path ? `<img class="recipe-image" src="${r.image_path}" alt="">` : '<div class="recipe-image" style="background:#f0dac8;"></div>'}
                <div class="recipe-info">
                    <div class="recipe-title">${r.title}</div>
                    <div class="recipe-author">
                        <div class="author-avatar">${getAvatar(r.author_picture, r.author_name)}</div>
                        <span>${r.author_name}</span>
                    </div>
                    <div class="recipe-likes">
                        <span class="like-btn" onclick="toggleLike(event, ${r.id})">${likedClass}</span>
                        <span class="likes-count-${r.id}">${r.likes_count}</span>
                    </div>
                </div>
            </div>
        `;
    });
    html += '</div>';
    if (filtered.length === 0) html = '<p style="text-align:center; color:#888; padding:20px;">Нет рецептов</p>';
    contentArea.innerHTML = html;
}

// --- Мои рецепты ---
async function loadMyRecipes() {
    const res = await fetch('/api/recipes/my');
    const recipes = await res.json();
    myRecipes = recipes;
    renderMyRecipes();
}

function renderMyRecipes() {
    let html = `
        <div class="add-recipe-circle" onclick="openCreateForm()">
            <div class="circle">+</div>
            <span>Добавить рецепт</span>
        </div>
        <div class="recipes-grid">
    `;
    myRecipes.forEach(r => {
        html += `
            <div class="recipe-card" onclick="viewRecipe(${r.id})">
                ${r.image_path ? `<img class="recipe-image" src="${r.image_path}" alt="">` : '<div class="recipe-image" style="background:#f0dac8;"></div>'}
                <div class="recipe-info">
                    <div class="recipe-title">${r.title}</div>
                    <div style="font-size:12px;color:#888;">${r.published ? 'Опубликован' : 'Черновик'}</div>
                </div>
            </div>
        `;
    });
    html += '</div>';
    if (myRecipes.length === 0) html = '<p style="text-align:center; color:#888; padding:20px;">Нет рецептов</p>';
    contentArea.innerHTML = html;
}

// --- Профиль ---
async function loadProfile() {
    const res = await fetch(`/api/users/${currentUser.id}/profile`);
    const profile = await res.json();
    const avatarHtml = profile.profile_picture 
        ? `<img src="${profile.profile_picture}" alt="">` 
        : `<div>${profile.full_name.charAt(0).toUpperCase()}</div>`;
    const html = `
        <div class="profile-header">
            <div class="profile-avatar">${avatarHtml}</div>
            <div class="profile-name">${profile.full_name}</div>
            <div class="profile-likes">❤️ ${profile.total_likes || 0}</div>
            <div class="profile-actions">
                <button class="btn btn-secondary" onclick="openEditProfileModal()">Редактировать</button>
                <button class="btn btn-secondary" id="install-pwa-btn">📲 Установить приложение</button>
            </div>
        </div>
    `;
    contentArea.innerHTML = html;
    setupInstallButton();
}

// --- Редактирование профиля ---
function openEditProfileModal() {
    document.getElementById('edit-profile-fullname').value = currentUser.full_name;
    document.getElementById('edit-profile-preview').innerHTML = currentUser.profile_picture 
        ? `<img src="${currentUser.profile_picture}">` 
        : '<span>+</span>';
    document.getElementById('edit-profile-modal').style.display = 'flex';
}

function closeEditProfileModal() {
    document.getElementById('edit-profile-modal').style.display = 'none';
}

document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = document.getElementById('edit-profile-fullname').value;
    const profilePic = document.getElementById('edit-profile-pic').files[0];

    const formData = new FormData();
    formData.append('full_name', fullName);
    if (profilePic) formData.append('profile_picture', profilePic);

    const res = await fetch('/api/users/me', {
        method: 'PUT',
        body: formData
    });
    if (res.ok) {
        closeEditProfileModal();
        const meRes = await fetch('/api/me');
        currentUser = await meRes.json();
        loadProfile();
    } else {
        alert('Ошибка при обновлении профиля');
    }
});

function getAvatar(pic, name) {
    if (pic) return `<img src="${pic}" style="width:100%;height:100%;border-radius:50%;">`;
    return name.charAt(0).toUpperCase();
}

// --- Лайк ---
async function toggleLike(event, recipeId) {
    event.stopPropagation();
    const res = await fetch(`/api/recipes/${recipeId}/like`, { method: 'POST' });
    const data = await res.json();
    const likeSpan = document.querySelector(`.likes-count-${recipeId}`);
    if (likeSpan) likeSpan.innerText = data.likes_count;
    const heartBtn = event.target;
    heartBtn.innerText = data.liked ? '❤️' : '🤍';
    const recipe = publishedRecipes.find(r => r.id === recipeId);
    if (recipe) {
        recipe.liked_by_me = data.liked;
        recipe.likes_count = data.likes_count;
    }
}

// --- Просмотр рецепта ---
async function viewRecipe(recipeId) {
    const res = await fetch(`/api/recipes/${recipeId}`);
    const recipe = await res.json();
    const isMine = recipe.user_id === currentUser.id;
    let actions = '';
    if (isMine) {
        actions = `
            <div style="display:flex; gap:10px; margin-top:20px;">
                <button class="btn btn-secondary" onclick="editRecipe(${recipe.id})">Редактировать</button>
                ${!recipe.published ? `<button class="btn" onclick="publishRecipe(${recipe.id})">Опубликовать</button>` : ''}
            </div>
        `;
    } else {
        actions = `
            <div style="margin-top:20px;">
                <span class="like-btn" onclick="toggleLike(event, ${recipe.id})">${recipe.liked_by_me ? '❤️' : '🤍'}</span> <span class="likes-count-${recipe.id}">${recipe.likes_count}</span>
            </div>
        `;
    }
    const authorHtml = `<div class="recipe-author"><div class="author-avatar">${getAvatar(recipe.author_picture, recipe.author_name)}</div> ${recipe.author_name}</div>`;
    document.getElementById('view-content').innerHTML = `
        ${recipe.image_path ? `<img src="${recipe.image_path}" alt="">` : ''}
        <h2>${recipe.title}</h2>
        ${authorHtml}
        <p>${recipe.description}</p>
        ${actions}
    `;
    document.getElementById('view-recipe-modal').style.display = 'flex';
}

function closeViewModal() {
    document.getElementById('view-recipe-modal').style.display = 'none';
}

// --- Публикация ---
async function publishRecipe(recipeId) {
    await fetch(`/api/recipes/${recipeId}/publish`, { method: 'POST' });
    closeViewModal();
    // Переключаемся на вкладку РецептХаб
    const habTab = document.querySelector('.nav-item[data-tab="hab"]');
    if (habTab) {
        habTab.click(); // имитируем клик
    } else {
        // fallback
        await loadPublishedRecipes();
        currentTab = 'hab';
        findMyBtn.style.display = 'block';
        navItems.forEach(n => n.classList.remove('active'));
        document.querySelector('.nav-item[data-tab="hab"]').classList.add('active');
    }
}

// --- Редактирование рецепта ---
function editRecipe(recipeId) {
    closeViewModal();
    fetch(`/api/recipes/${recipeId}`).then(res => res.json()).then(recipe => {
        editingRecipeId = recipeId;
        document.getElementById('form-title').innerText = 'Редактировать рецепт';
        document.getElementById('recipe-title').value = recipe.title;
        document.getElementById('recipe-description').value = recipe.description;
        if (recipe.image_path) {
            document.getElementById('image-preview').innerHTML = `<img src="${recipe.image_path}">`;
        } else {
            document.getElementById('image-preview').innerHTML = '<span>+</span>';
        }
        document.getElementById('recipe-form-modal').style.display = 'flex';
    });
}

// --- Создание ---
function openCreateForm() {
    editingRecipeId = null;
    document.getElementById('form-title').innerText = 'Добавить рецепт';
    document.getElementById('recipe-title').value = '';
    document.getElementById('recipe-description').value = '';
    document.getElementById('image-preview').innerHTML = '<span>+</span>';
    document.getElementById('recipe-form-modal').style.display = 'flex';
}

function closeRecipeForm() {
    document.getElementById('recipe-form-modal').style.display = 'none';
}

// Выбор фото для рецепта
function triggerFileInput() {
    document.getElementById('image-input').click();
}
document.getElementById('image-input').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(ev) {
            document.getElementById('image-preview').innerHTML = `<img src="${ev.target.result}">`;
        };
        reader.readAsDataURL(file);
    }
});

// Выбор фото для профиля
function triggerProfileFileInput() {
    document.getElementById('edit-profile-pic').click();
}
document.getElementById('edit-profile-pic').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(ev) {
            document.getElementById('edit-profile-preview').innerHTML = `<img src="${ev.target.result}">`;
        };
        reader.readAsDataURL(file);
    }
});

// Сохранение рецепта
document.getElementById('recipe-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    const formData = new FormData();
    formData.append('title', document.getElementById('recipe-title').value);
    formData.append('description', document.getElementById('recipe-description').value);
    const imageFile = document.getElementById('image-input').files[0];
    if (imageFile) formData.append('image', imageFile);

    if (editingRecipeId) {
        const recipeRes = await fetch(`/api/recipes/${editingRecipeId}`);
        const recipe = await recipeRes.json();
        formData.append('published', recipe.published ? 'true' : 'false');
        const res = await fetch(`/api/recipes/${editingRecipeId}`, {
            method: 'PUT',
            body: formData
        });
        if (res.ok) {
            closeRecipeForm();
            loadMyRecipes();
            loadPublishedRecipes();
        }
    } else {
        formData.append('published', 'false');
        const res = await fetch('/api/recipes', {
            method: 'POST',
            body: formData
        });
        if (res.ok) {
            closeRecipeForm();
            loadMyRecipes();
        }
    }
});

// --- Кнопка "Найти мои рецепты" ---
findMyBtn.addEventListener('click', () => {
    filterMyPublished = !filterMyPublished;
    findMyBtn.innerText = filterMyPublished ? 'Все рецепты' : '🔍 Мои рецепты';
    renderPublishedRecipes();
});

// ==================== PWA ====================
function setupPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (!window.matchMedia('(display-mode: standalone)').matches) {
            const installBtn = document.getElementById('install-pwa-btn');
            if (installBtn) installBtn.style.display = 'block';
        }
    });

    window.addEventListener('appinstalled', () => {
        console.log('Приложение установлено');
        deferredPrompt = null;
        const installBtn = document.getElementById('install-pwa-btn');
        if (installBtn) installBtn.style.display = 'none';
    });
}

function setupInstallButton() {
    const installBtn = document.getElementById('install-pwa-btn');
    if (!installBtn) return;
    
    if (window.matchMedia('(display-mode: standalone)').matches) {
        installBtn.style.display = 'none';
        return;
    }

    installBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            console.log(`Пользователь ${outcome === 'accepted' ? 'установил' : 'отказался'} приложение`);
            deferredPrompt = null;
            installBtn.style.display = 'none';
        } else {
            alert('Установка уже доступна через меню браузера (Добавить на главный экран)');
        }
    });
}