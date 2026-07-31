// HOT AI - Core: Auth, Utils, Navigation
// === 登录守卫（已放宽：匿名可访问 dashboard 等只读页面；具体操作需登录） ===
const _AUTH_TOKEN = localStorage.getItem('hotai_token');
let _AUTH_USER = (() => { try { return JSON.parse(localStorage.getItem('hotai_user')||'{}'); } catch(e){return{}} })();
if (_AUTH_TOKEN) {
    fetch('/auth/me', {headers:{'Authorization':'Bearer '+_AUTH_TOKEN}})
        .then(r => { if(!r.ok) throw 0; return r.json(); })
        .then(u => {
            localStorage.setItem('hotai_user', JSON.stringify(u));
            _AUTH_USER = u;
            window._currentUser = u;
        })
        .catch(() => {
            // token 失效 → 清掉，但不强制跳登录（可继续匿名浏览）
            localStorage.removeItem('hotai_token');
            localStorage.removeItem('hotai_user');
            _AUTH_USER = {};
        });
} else {
    _AUTH_USER = {};
}

// 仅匿名访问允许的页面（其他页面需登录）
// 注：无限画布(canvas)已改为需登录访问，游客点击会被路由守卫拦截并引导登录
const _ANON_ALLOWED_PAGES = new Set(['dashboard']);
const _ADMIN_ONLY_PAGES = new Set(['admin']);  // 仅 admin/operator 可访问

function isLoggedIn() { return !!localStorage.getItem('hotai_token'); }
function isAdmin() { return isLoggedIn() && (_AUTH_USER && _AUTH_USER.role === 'admin'); }
function isOperator() { return isLoggedIn() && (_AUTH_USER && (_AUTH_USER.role === 'admin' || _AUTH_USER.role === 'operator')); }

function requireLogin(action) {
    if (!isLoggedIn()) {
        if (confirm('该操作需要登录。是否前往登录？')) {
            window.location.href = '/login?redirect=' + encodeURIComponent(location.pathname);
        }
        return false;
    }
    if (!_AUTH_USER || _AUTH_USER.is_active === false) {
        toast('账号未激活，请联系管理员', 'err');
        return false;
    }
    return true;
}

// 发帖前检查权限：所有已登录且已激活的用户均可发布
function requirePublishRole() {
    if (!requireLogin('发布')) return false;
    return true;
}

// ===== 外观主题切换（浅色 / 灰色） =====
function applyThemeUI() {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    var icon = document.getElementById('theme-toggle-icon');
    var label = document.getElementById('theme-toggle-label');
    // 按钮显示的是"点击后会切到的目标"
    if (icon) icon.textContent = isDark ? '☀️' : '🌙';
    if (label) label.textContent = isDark ? '浅色外观' : '灰色外观';
}
function toggleTheme() {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
        document.documentElement.removeAttribute('data-theme');
        try { localStorage.setItem('hotai_theme', 'light'); } catch (e) {}
    } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        try { localStorage.setItem('hotai_theme', 'dark'); } catch (e) {}
    }
    applyThemeUI();
    // 画布若已初始化，重绘一次以刷新用到主题色的动态元素
    try { if (typeof cvFit === 'function' && window.CV && CV.stage) cvFit(); } catch (e) {}
}
// 页面加载后同步按钮文案
document.addEventListener('DOMContentLoaded', applyThemeUI);

function logout() {
    if (!confirm('确定退出登录？')) return;    localStorage.removeItem('hotai_token');
    localStorage.removeItem('hotai_user');
    window.location.href = '/social/';
}

async function changeMyPassword() {
    const oldP = prompt('请输入原密码：');
    if (!oldP) return;
    const newP = prompt('请输入新密码（至少 4 位）：');
    if (!newP || newP.length < 4) { alert('新密码至少 4 位'); return; }
    try {
        const r = await fetch('/auth/change-password', {
            method:'POST',
            headers:{'Content-Type':'application/json','Authorization':'Bearer '+(localStorage.getItem('hotai_token')||'')},
            body: JSON.stringify({old_password: oldP, new_password: newP})
        });
        const d = await r.json();
        if (r.ok) alert('✅ 密码已更新，下次登录请使用新密码');
        else alert('❌ ' + (d.detail || '修改失败'));
    } catch(e) { alert('❌ ' + e.message); }
}

const API = '/api/social';
let page = 'dashboard';
let S = { contents: [], accounts: [], tasks: [], stats: null };

// ===== 部署更新检测：后台版本变化时提示用户刷新 =====
let _lastBuildTime = null;
setInterval(async () => {
    try {
        const r = await fetch('/health');
        const d = await r.json();
        if (_lastBuildTime === null) { _lastBuildTime = d.build_time; return; }
        if (d.build_time && d.build_time !== _lastBuildTime) {
            _lastBuildTime = d.build_time;
            // 弹出刷新提示条
            let bar = document.getElementById('update-bar');
            if (!bar) {
                bar = document.createElement('div');
                bar.id = 'update-bar';
                bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:linear-gradient(90deg,#FF6A00,#0052D9);color:#fff;text-align:center;padding:10px 16px;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 2px 12px rgba(0,0,0,.3)';
                bar.innerHTML = '🔄 后台已更新，点击刷新页面获取最新功能';
                bar.onclick = () => location.reload();
                document.body.prepend(bar);
            }
        }
    } catch(e) {}
}, 60000);

function _authHeaders(extra) {
    const h = Object.assign({}, extra || {});
    // 实时从 localStorage 读 token（不用页面加载时的快照常量，
    // 否则 token 过期被清后仍会带旧失效 token 请求 → 401）
    const tk = localStorage.getItem('hotai_token');
    if (tk) h['Authorization'] = 'Bearer ' + tk;
    return h;
}
// 统一处理 401：登录已过期，静默清理凭证，保持游客模式继续浏览
// 不再弹出"登录已过期"提示框，用户执行创作动作时再走 requireLogin 引导登录
function _handle401() {
    localStorage.removeItem('hotai_token');
    localStorage.removeItem('hotai_user');
    if (typeof _AUTH_USER !== 'undefined') _AUTH_USER = {};
    // 同步顶部登录/用户区块为匿名态
    try { refreshUserInfo && refreshUserInfo(); } catch(e) {}
}
async function $get(p, opts) {
    const ctrl = new AbortController();
    const timeoutMs = (opts && opts.timeout) || 30000;
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const r = await fetch(API + p, {headers: _authHeaders(), signal: ctrl.signal});
        if (r.status === 401) { _handle401(); throw new Error('请登录后继续操作'); }
        if (!r.ok) throw new Error((await r.json().catch(()=>({}))).detail || r.statusText);
        return r.json();
    } finally {
        clearTimeout(t);
    }
}
async function $post(p, d, opts) {
    const ctrl = new AbortController();
    const timeoutMs = (opts && opts.timeout) || 30000;
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const r = await fetch(API + p, { method: 'POST', headers: _authHeaders({'Content-Type':'application/json'}), body: JSON.stringify(d), signal: ctrl.signal });
        if (r.status === 401) { _handle401(); throw new Error('请登录后继续操作'); }
        if (!r.ok) throw new Error((await r.json().catch(()=>({}))).detail || r.statusText);
        return r.json();
    } finally {
        clearTimeout(t);
    }
}
async function $put(p, d, opts) {
    const ctrl = new AbortController();
    const timeoutMs = (opts && opts.timeout) || 30000;
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const r = await fetch(API + p, { method: 'PUT', headers: _authHeaders({'Content-Type':'application/json'}), body: JSON.stringify(d), signal: ctrl.signal });
        if (r.status === 401) { _handle401(); throw new Error('请登录后继续操作'); }
        if (!r.ok) throw new Error((await r.json().catch(()=>({}))).detail || r.statusText);
        return r.json();
    } finally {
        clearTimeout(t);
    }
}
async function $del(p, opts) {
    const ctrl = new AbortController();
    const timeoutMs = (opts && opts.timeout) || 30000;
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const r = await fetch(API + p, { method: 'DELETE', headers: _authHeaders(), signal: ctrl.signal });
        if (r.status === 401) { _handle401(); throw new Error('请登录后继续操作'); }
        if (!r.ok) throw new Error((await r.json().catch(()=>({}))).detail || r.statusText);
        return r.status === 204 ? {} : r.json();
    } finally {
        clearTimeout(t);
    }
}

function go(p) {
    // 路由守卫：受限页面 → 要求登录；admin 页面 → 要求 admin 角色
    if (_ADMIN_ONLY_PAGES.has(p)) {
        if (!isLoggedIn()) {
            toast('后台仅管理员可访问，请先登录', 'err');
            if (confirm('需要管理员权限。是否前往登录？')) {
                window.location.href = '/login?redirect=/social/';
            }
            return;
        }
        if (!isAdmin()) {
            toast('仅管理员可访问该页面', 'err');
            return;
        }
    } else if (!_ANON_ALLOWED_PAGES.has(p)) {
        // 'create' / 'accounts' / 'tasks' 等具体操作页面需要登录
        if (!isLoggedIn()) {
            if (confirm('该页面需要登录后才能访问。是否前往登录？')) {
                window.location.href = '/login?redirect=/social/';
            }
            return;
        }
        if (_AUTH_USER && _AUTH_USER.is_active === false) {
            toast('账号未激活，请联系管理员', 'err');
            return;
        }
    }
    page = p;
    document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.page === p));
    render();
    document.querySelector('.main').scrollTop = 0;
    // 移动端：切换页面后自动关闭侧边栏
    toggleSidebar(false);
}

function toggleSidebar(force) {
    const sb = document.querySelector('.sidebar');
    if (!sb) return;
    const isOpen = sb.classList.contains('is-open');
    const next = (force === true || force === false) ? force : !isOpen;
    sb.classList.toggle('is-open', next);
}

function render() {
    const el = document.getElementById('app');
    const fn = { dashboard: pgDash, contents: pgContents, create: pgCreate, calendar: pgCal, accounts: pgAccounts, tasks: pgTasks, media: pgMedia, templates: pgTemplates, admin: pgAdmin, logs: pgLogs, models: pgModels, studio: pgStudio, canvas: pgCanvas };
    (fn[page] || pgDash)(el);
}

