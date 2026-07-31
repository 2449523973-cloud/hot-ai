<script>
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

// === 数据概览 ===
async function pgDash(el) {
    el.innerHTML = '<div class="spinner"></div>';
    try { S.stats = await $get('/dashboard'); } catch(e) { S.stats = {total_contents:0,published_count:0,scheduled_count:0,draft_count:0,total_views:0,total_likes:0,accounts:[],recent_publishes:[],upcoming_scheduled:[]}; }
    let hero = { images: [] };
    try { hero = await $get('/hero'); } catch(e) {}
    const s = S.stats;
    el.innerHTML = `
        <div class="page-header">
            <div><h2>数据概览</h2><p class="desc">社媒内容运营一站式管理中心</p></div>
            <div style="display:flex;gap:12px;align-items:center">
                <div class="chat-fab" onclick="toggleChat()" title="点我进行创作">
                    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="position:relative;z-index:2;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.3));flex-shrink:0">
                        <defs>
                            <linearGradient id="fabIconGrad2" x1="50%" y1="0%" x2="50%" y2="100%">
                                <stop offset="0%" stop-color="#ffffff"/>
                                <stop offset="70%" stop-color="#ffec8b"/>
                                <stop offset="100%" stop-color="#fff3a0"/>
                            </linearGradient>
                        </defs>
                        <path d="M16 3 C 14.5 7, 8.5 11, 8.5 17.5 C 8.5 24, 11.5 29, 16 29 C 20.5 29, 23.5 24, 23.5 17.5 C 23.5 13, 21 11, 19 8.5 C 20 12, 18 14, 17 14 C 18.5 10, 17 6, 16 3 Z" fill="url(#fabIconGrad2)"/>
                        <ellipse cx="16" cy="22" rx="2" ry="3" fill="#ffffff" opacity="0.9"/>
                    </svg>
                    <span class="chat-fab-text">创作</span>
                    <span class="chat-fab-badge">AI</span>
                </div>
                <button class="btn btn-primary btn-lg" onclick="toggleChat()">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    AI 创作
                </button>
            </div>
        </div>

        <div class="hero-section">
            <div class="hero-header">
                <h3>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4.09 12.11a1 1 0 0 0 .76 1.65H11l-1 8.24 8.91-10.11a1 1 0 0 0-.76-1.65H13V2z"/></svg>
                    精选内容
                </h3>
                <span style="font-size:11px;color:var(--text-muted)">在「内容管理」中设为精选 →</span>
            </div>
            <div class="hero-carousel-wrap" id="hero-carousel-wrap">
                <button class="hero-carousel-nav prev" onclick="heroCarouselPrev()" title="上一页">‹</button>                <div class="hero-scroll" id="hero-scroll">
                    ${hero.images.map((h, i) => {
                        const isVideo = h.type === 'video' || /\.(mp4|webm|mov|m4v)$/i.test(h.url||'');
                        return `
                    <div class="hero-card" data-hero-idx="${i}" data-hero-id="${h.id||0}" style="position:relative" onclick="previewContent(${h.id||0})" title="点击预览内容">
                        ${isVideo
                            ? `<video src="${h.url}" autoplay muted loop playsinline preload="metadata" onerror="this.parentElement.style.display='none'"></video>`
                            : `<img src="${h.url}" alt="${h.title||''}" onerror="this.parentElement.style.display='none'">`}
                        <div class="hero-card-mask">
                            <span class="hero-card-tag">${isVideo ? '🎬 ' : ''}${h.tag||'精选'}</span>
                            <div class="hero-card-title">${h.title||'精选内容'}</div>
                        </div>
                        ${h.id ? `
                        <div style="position:absolute;top:6px;right:6px;display:flex;gap:4px;opacity:0;transition:opacity .15s" onmouseover="this.style.opacity=1" class="hero-actions">
                            ${i > 0 ? `<button onclick="event.stopPropagation();heroMove(${h.id},'up')" title="前移" style="width:26px;height:26px;border:none;border-radius:50%;background:rgba(0,0,0,0.65);color:#fff;cursor:pointer;font-size:14px">←</button>` : ''}
                            ${i < hero.images.length - 1 ? `<button onclick="event.stopPropagation();heroMove(${h.id},'down')" title="后移" style="width:26px;height:26px;border:none;border-radius:50%;background:rgba(0,0,0,0.65);color:#fff;cursor:pointer;font-size:14px">→</button>` : ''}
                            <button onclick="event.stopPropagation();heroCardUnfeature(${h.id})" title="取消首页精选" style="width:26px;height:26px;border:none;border-radius:50%;background:rgba(0,0,0,0.65);color:#fff;cursor:pointer;font-size:12px">★</button>
                        </div>
                        ` : ''}
                    </div>`;
                    }).join('')}
                </div>
                <button class="hero-carousel-nav next" onclick="heroCarouselNext()" title="下一页">›</button>
            </div>
            <div class="hero-dots" id="hero-dots"></div>
        </div>

        <div class="stats-row">
            <div class="stat-box c1" onclick="go('contents')" style="cursor:pointer">
                <div class="stat-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/></svg></div>
                <div class="num">${s.total_contents}</div><div class="label">内容总数 →</div>
            </div>
            <div class="stat-box c2" onclick="navToFilter('contents','published')" style="cursor:pointer">
                <div class="stat-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg></div>
                <div class="num">${s.published_count}</div><div class="label">已发布 →</div>
            </div>
            <div class="stat-box c3" onclick="navToFilter('contents','scheduled')" style="cursor:pointer">
                <div class="stat-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
                <div class="num">${s.scheduled_count}</div><div class="label">待发布 →</div>
            </div>
            <div class="stat-box c4" onclick="go('logs')" style="cursor:pointer">
                <div class="stat-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></div>
                <div class="num">${s.total_views}</div><div class="label">总浏览量 →</div>
            </div>
        </div>
        <div class="grid-2">
            <div class="card">
                <div class="card-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>
                    已支持平台
                </div>
                ${(() => {
                    const platforms = [
                        { key: 'douyin', name: '抖音' },
                        { key: 'xiaohongshu', name: '小红书' },
                        { key: 'wechat_channel', name: '视频号' },
                        { key: 'wechat_mini', name: '小程序' },
                        { key: 'personal_website', name: '网站' },
                    ];
                    return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${platforms.map(p => `
                        <div class="acct-card" style="margin:0;cursor:pointer;display:flex;align-items:center;gap:10px;padding:10px 12px" onclick="go('accounts')">
                            <span class="plogo ${pLogo(p.key)}" style="width:28px;height:28px;display:inline-block;flex-shrink:0"></span>
                            <div style="flex:1;min-width:0"><h4 style="margin:0;font-size:13px">${p.name}</h4><p style="margin:2px 0 0;font-size:11px;color:var(--text-muted)">已支持</p></div>
                            <div class="dot dot-on" title="已支持"></div>
                        </div>
                    `).join('')}</div>`;
                })()}
            </div>
            <div class="card">
                <div class="card-title" style="display:flex;justify-content:space-between;align-items:center">
                    <span style="display:flex;align-items:center;gap:6px">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><path d="M13 2L4.09 12.11a1 1 0 0 0 .76 1.65H11l-1 8.24 8.91-10.11a1 1 0 0 0-.76-1.65H13V2z"/></svg>
                        全网热榜 · 实时爆款
                        <span id="trending-updated" style="font-size:10px;color:var(--text-muted);font-weight:400">--</span>
                    </span>
                    <button onclick="refreshTrending(true)" id="trending-refresh-btn" style="background:transparent;border:1px solid var(--border);border-radius:5px;color:var(--text-muted);font-size:11px;padding:3px 8px;cursor:pointer">🔄 刷新</button>
                </div>
                <div class="tabs" style="border-bottom:1px solid var(--border);margin-bottom:0;padding-bottom:0">
                    ${[
                        ['xiaohongshu','小红书','#ff2442','xhs'],
                        ['douyin','抖音','#fe2c55','dy'],
                        ['wechat_channel','百度热搜','#4e6ef2','bd'],
                        ['weibo','微博','#e6162d','wb']
                    ].map(([k,n,c,cls]) =>
                        `<div class="tab ${(window._trendTab||'xiaohongshu')===k?'active':''}" onclick="window._trendTab='${k}';renderTrendingList()" style="padding:10px 12px;font-size:12.5px;border-bottom:2px solid transparent;display:inline-flex;align-items:center;gap:5px;cursor:pointer;border-radius:6px 6px 0 0;transition:all .15s;${(window._trendTab||'xiaohongshu')===k?`color:#fff;background:${c};border-bottom-color:${c};font-weight:700;`:`color:var(--text-muted);`}"><span class="plogo plogo-${cls}"></span>${n}</div>`
                    ).join('')}
                </div>
                <div id="trending-list" style="max-height:540px;overflow-y:auto;padding:8px 0">
                    <div class="empty" style="padding:30px"><div class="spinner"></div><p style="font-size:12px;margin-top:8px">加载热榜中…</p></div>
                </div>
            </div>
        </div>
        <div id="gen-result" style="margin-top:20px;max-width:780px"></div>`;

    // 初始加载热榜
    refreshTrending(false);
    // 初始化精选内容轮播
    setTimeout(initHeroCarousel, 100);
}

// === 全网热榜 ===
let _trendingData = null;

async function refreshTrending(force) {
    const btn = document.getElementById('trending-refresh-btn');
    if (btn) { btn.disabled = true; btn.textContent = '加载中…'; }
    try {
        _trendingData = await $get('/trending' + (force ? '?force=true' : ''));
    } catch(e) {
        _trendingData = { xiaohongshu: [], douyin: [], wechat_channel: [], weibo: [] };
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🔄 刷新'; }
    }
    renderTrendingList();
}

function renderTrendingList() {
    const tab = window._trendTab || 'xiaohongshu';
    const list = (_trendingData && _trendingData[tab]) || [];
    const updatedEl = document.getElementById('trending-updated');
    if (updatedEl && _trendingData && _trendingData.updated_at) {
        const dt = new Date(_trendingData.updated_at * 1000);
        updatedEl.textContent = `· ${dt.getHours().toString().padStart(2,'0')}:${dt.getMinutes().toString().padStart(2,'0')} 更新（每小时自动）`;
    }
    const cont = document.getElementById('trending-list');
    if (!cont) return;
    if (!list.length) {
        cont.innerHTML = '<div class="empty" style="padding:24px"><p style="font-size:12.5px">该平台暂无热榜数据</p><p style="font-size:11px;color:var(--text-muted);margin-top:4px">点击 "🔄 刷新" 重试，或稍后再试</p></div>';
        return;
    }
    cont.innerHTML = list.map((item, i) => {
        const rankColor = i < 3 ? '#ff4d1a' : (i < 10 ? '#ff8c4a' : 'var(--text-muted)');
        const rankBg = i < 3 ? 'background:linear-gradient(135deg,#ff6b35,#ff4d1a);color:white' : '';
        return `
        <a href="${item.url||'#'}" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--border);text-decoration:none;color:inherit;transition:background .15s" onmouseover="this.style.background='var(--accent-light)'" onmouseout="this.style.background=''">
            <div style="flex:0 0 26px;height:22px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:${rankColor};${rankBg};border-radius:4px">${item.rank || i+1}</div>
            <div style="flex:1;min-width:0">
                <div style="font-size:13px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(item.title||'')}</div>
                <div style="font-size:10.5px;color:var(--text-muted);margin-top:2px;display:flex;gap:8px">
                    ${item.hot ? `🔥 ${escapeHtml(String(item.hot).slice(0,12))}` : ''}
                    ${item.label ? `<span style="background:#fff5f0;color:var(--accent);padding:0 5px;border-radius:3px">${escapeHtml(item.label)}</span>` : ''}
                    ${item.author ? `<span>· ${escapeHtml(item.author)}</span>` : ''}
                </div>
            </div>
            <button onclick="event.preventDefault();useTrendAsTopic('${escapeHtml(item.title||'').replace(/'/g, '&#39;')}')" style="flex:0 0 auto;background:transparent;border:1px solid var(--border);border-radius:4px;font-size:11px;padding:3px 8px;color:var(--text-muted);cursor:pointer">借用</button>
        </a>`;
    }).join('');
}

function useTrendAsTopic(title) {
    const t = (title||'').replace(/&#39;/g, "'");
    if (!t) return;
    // 弹一个轻量选择器：图文 / 视频 / 聊天框创作
    let dlg = document.getElementById('modal-trend-pick');
    if (!dlg) {
        dlg = document.createElement('div');
        dlg.id = 'modal-trend-pick';
        dlg.className = 'modal-overlay';
        dlg.onclick = (e) => { if (e.target === dlg) closeM('modal-trend-pick'); };
        document.body.appendChild(dlg);
    }
    dlg.innerHTML = `
    <div class="modal" style="max-width:520px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
            <h3 style="margin:0;font-size:17px">🔥 借用热搜创作</h3>
            <button onclick="closeM('modal-trend-pick')" style="background:none;border:none;font-size:22px;cursor:pointer;color:#999">×</button>
        </div>
        <div style="background:rgba(255,107,53,0.06);border:1px solid rgba(255,107,53,0.2);border-radius:6px;padding:10px 12px;margin-bottom:14px">
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px">主题</div>
            <div style="font-size:14px;font-weight:600;color:var(--text-primary)">${escapeHtml(t)}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
            <button class="btn btn-outline" style="padding:14px;display:flex;flex-direction:column;align-items:center;gap:6px" onclick="useTrendInModal('${t.replace(/'/g, "\\'")}', 'image_text')">
                <span style="font-size:24px">🖼️</span>
                <span style="font-size:13px;font-weight:600">图文创作</span>
                <span style="font-size:10px;color:var(--text-muted)">配置 VOD 生图模型</span>
            </button>
            <button class="btn btn-outline" style="padding:14px;display:flex;flex-direction:column;align-items:center;gap:6px" onclick="useTrendInModal('${t.replace(/'/g, "\\'")}', 'video')">
                <span style="font-size:24px">🎬</span>
                <span style="font-size:13px;font-weight:600">视频创作</span>
                <span style="font-size:10px;color:var(--text-muted)">配置 VOD 生视频模型</span>
            </button>
        </div>
        <button class="btn btn-primary" style="width:100%;padding:12px" onclick="useTrendInChat('${t.replace(/'/g, "\\'")}')">
            💬 直接在聊天框创作 (可对话调整)
        </button>
        <div style="font-size:11px;color:var(--text-muted);margin-top:10px;text-align:center">
            模型可在聊天框内通过「图片模型/视频模型」下拉切换，或在『模型设置』中心配置默认值
        </div>
    </div>`;
    openM('modal-trend-pick');
}

// 打开 AI 创作弹窗（带 content_type 预选）
function useTrendInModal(title, contentType) {
    closeM('modal-trend-pick');
    openM('modal-ai');
    setTimeout(() => {
        const f = document.getElementById('form-ai');
        if (!f) return;
        const tInp = f.querySelector('input[name="topic"]');
        if (tInp) { tInp.value = title; }
        const ctSel = f.querySelector('select[name="content_type"]');
        if (ctSel) { ctSel.value = contentType; }
        if (tInp) tInp.focus();
    }, 200);
}

// 直接发到聊天框创作
function useTrendInChat(title) {
    closeM('modal-trend-pick');
    // 打开聊天框
    const panel = document.getElementById('chat-panel');
    if (panel && !panel.classList.contains('show')) {
        toggleChat();
    }
    setTimeout(() => {
        const inp = document.getElementById('chat-text');
        if (inp) {
            inp.value = `写一篇关于「${title}」的爆款帖子`;
            inp.focus();
            // 自动发送
            sendChat();
        }
    }, 350);
}

// 每小时自动刷新（也作为页面打开时的兜底定时）
if (!window._trendingTimer) {
    window._trendingTimer = setInterval(() => {
        if (page === 'dashboard') refreshTrending(false);
    }, 60 * 60 * 1000);  // 1h
}

// === 内容管理 ===
let _contentKw = '';
let _contentStatusFilter = 'all';
async function pgContents(el) {
    el.innerHTML = '<div class="spinner"></div>';
    const params = new URLSearchParams();
    params.set('limit', '500');
    if (_contentKw) params.set('keyword', _contentKw);
    try { S.contents = await $get('/contents?' + params.toString()); } catch(e) { S.contents = []; }
    el.innerHTML = `
        <div class="page-header">
            <div><h2>内容管理</h2><p class="desc">统一管理所有平台的图文与视频内容</p></div>
            <button class="btn btn-primary btn-lg" onclick="toggleChat()">+ 新建内容</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
            <input id="content-search-input" type="text" placeholder="🔍 搜索标题或正文关键字..." value="${escapeHtml(_contentKw)}"
                style="flex:1;padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13px"
                onkeydown="if(event.key==='Enter'){_contentKw=this.value.trim();pgContents(document.getElementById('app'));}">
            <button class="btn btn-primary" onclick="_contentKw=document.getElementById('content-search-input').value.trim();pgContents(document.getElementById('app'))">搜索</button>
            ${_contentKw ? `<button class="btn btn-outline" onclick="_contentKw='';pgContents(document.getElementById('app'))">清除</button>` : ''}
        </div>
        <div class="tabs">
            <div class="tab ${_contentStatusFilter==='all'?'active':''}" onclick="filterC('all',this)">全部 (${S.contents.length})</div>
            <div class="tab ${_contentStatusFilter==='draft'?'active':''}" onclick="filterC('draft',this)">草稿</div>
            <div class="tab ${_contentStatusFilter==='pending_review'?'active':''}" onclick="filterC('pending_review',this)">待审核</div>
            <div class="tab ${_contentStatusFilter==='scheduled'?'active':''}" onclick="filterC('scheduled',this)">已排期</div>
            <div class="tab ${_contentStatusFilter==='published'?'active':''}" onclick="filterC('published',this)">已发布</div>
        </div>
        <div class="grid-auto" id="clist">${renderCards(_contentStatusFilter==='all'?S.contents:S.contents.filter(c=>c.status===_contentStatusFilter))}</div>`;
}

function renderCards(list) {
    if (!list.length) return `<div class="empty" style="grid-column:1/-1">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/></svg>
        <h3>暂无内容</h3><p>点击右上角按钮创建新内容</p>
    </div>`;
    return list.map(c => {
        let mediaTag = '';
        if (c.video_url) {
            const vp = c.video_url;
            let vurl;
            if (vp.startsWith('http')) {
                vurl = vp;
            } else {
                const vi = vp.indexOf('/generated-images/');
                vurl = vi >= 0 ? vp.substring(vi) : '/generated-images/' + vp.split('/').pop();
            }
            mediaTag = `<video src="${vurl}" muted preload="metadata" style="width:100%;height:100%;object-fit:cover;background:#000" onmouseover="this.play()" onmouseout="this.pause();this.currentTime=0"></video><div style="position:absolute;top:6px;right:6px;background:rgba(0,0,0,0.6);color:white;font-size:10px;padding:2px 6px;border-radius:4px">🎬 视频</div>`;
        } else if (c.images && c.images.length) {
            const p = c.images[0];
            const i = p.indexOf('/generated-images/');
            const imgUrl = i >= 0 ? p.substring(i) : '/generated-images/' + p.split('/').pop();
            mediaTag = `<img src="${imgUrl}" style="width:100%;height:100%;object-fit:cover" onerror="this.parentElement.textContent='暂无图片'">`;
        } else {
            mediaTag = '暂无媒体';
        }
        return `
        <div class="c-card">
            <div class="c-card-img" style="position:relative">${c.is_featured ? '<span style="position:absolute;top:8px;left:8px;z-index:2;font-size:10px;background:linear-gradient(90deg,#ff6b35,#ff4d1a);color:#fff;padding:2px 8px;border-radius:4px;font-weight:700">⭐ 精选</span>' : ''}${mediaTag}</div>
            <div class="c-card-body">
                <h4>${c.title}</h4>
                <p>${c.body||''}</p>
                <div class="c-card-foot" style="margin-bottom:10px">
                    <span class="ptag ptag-${pTag(c.platform)}">${pName(c.platform)}</span>
                    <span class="badge ${statusCls(c.status)}">${statusTxt(c.status)}</span>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn btn-sm" style="padding:4px 8px;font-size:11px;${c.is_featured?'background:#ff6b35;color:#fff;border:none':'border:1px solid var(--border);background:#fff'}" onclick="toggleContentFeatured(${c.id})">${c.is_featured?'★':'☆'}</button>
                    <button class="btn btn-sm btn-primary" onclick="previewContent(${c.id})">预览</button>
                    <button class="btn btn-sm btn-outline" onclick="editContent(${c.id})">编辑</button>
                    <button class="btn btn-sm btn-outline" onclick="openMediaEditor(${c.id})" title="二次剪辑：裁剪/滤镜/水印/速率">✂️ 剪辑</button>
                    ${c.status !== 'published' ? `<button class="btn btn-sm btn-outline" style="border-color:var(--success);color:var(--success)" onclick="realPublish(${c.id})">发布</button>` : `<button class="btn btn-sm btn-outline" onclick="realPublish(${c.id})">重发</button>`}
                    ${['douyin','xiaohongshu'].includes(c.platform) ? `<button class="btn btn-sm btn-outline" style="border-color:#f59e0b;color:#f59e0b" onclick="localPublish(${c.id})" title="通过你本地电脑的网络发布（需本地发布 Agent 在线）">🏠 本地发布</button>` : ''}
                    <button class="btn btn-sm btn-primary" style="background:linear-gradient(90deg,var(--fire-1),var(--fire-3));border:none" onclick="publishAll(${c.id})">🚀 三端同步</button>
                    <button class="btn btn-sm btn-outline" onclick="publishMatrix(${c.id})" title="选择多个账号矩阵发布">🎯 矩阵发布</button>
                    <button class="btn btn-sm btn-outline" onclick="publishMatrix(${c.id}, true)" title="把内容填到目标账号的草稿箱（不发布上线）">📝 存到草稿箱</button>
                    <button class="btn btn-sm btn-outline" onclick="saveAsTemplate(${c.id})" title="把这条内容的风格沉淀为模板">💎 存为模板</button>
                    <button class="btn btn-sm" style="color:var(--danger);border:1px solid rgba(239,68,68,0.3);background:transparent" onclick="delContent(${c.id})">删除</button>
                </div>
            </div>
        </div>`;
    }).join('');
}

function filterC(s, t) {
    _contentStatusFilter = s;
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
    if (t) t.classList.add('active');
    document.getElementById('clist').innerHTML = renderCards(s === 'all' ? S.contents : S.contents.filter(c => c.status === s));
}

function renderPublishStatus(c) {
    const recs = c.publish_records || [];
    if (!recs.length) return '';
    const statusIcon = { completed: '✅', failed: '❌', running: '⏳', pending: '⏸️' };
    return `<div style="margin-bottom:10px;padding:8px 10px;background:var(--bg-input);border-radius:8px;font-size:12px">
        <div style="font-weight:600;color:var(--text-secondary);margin-bottom:6px">发布记录</div>
        ${recs.map(r => {
            const icon = statusIcon[r.status] || '•';
            const platName = pName(r.platform);
            const accName = r.account_name || '';
            const err = r.error_message ? `<div style="color:var(--danger);font-size:11px;margin-top:2px;word-break:break-all;max-height:60px;overflow-y:auto;cursor:pointer" onclick="this.style.maxHeight=this.style.maxHeight==='60px'?'none':'60px'">${escapeHtml(r.error_message)}</div>` : '';
            const url = r.platform_url ? `<a href="${r.platform_url}" target="_blank" style="color:var(--fire-1);font-size:11px;margin-left:6px">查看→</a>` : '';
            return `<div style="display:flex;align-items:baseline;gap:6px;padding:3px 0;${r.status==='failed'?'':''}">
                <span>${icon}</span>
                <span class="plogo ${pLogo(r.platform)}" style="width:14px;height:14px;display:inline-block;flex-shrink:0"></span>
                <span style="color:var(--text-primary)">${platName}</span>
                ${accName ? `<span style="color:var(--text-muted)">· ${escapeHtml(accName)}</span>` : ''}
                ${url}
                ${err}
            </div>`;
        }).join('')}
    </div>`;
}

// === AI 创作 ===
function pgCreate(el) {
    // 直接打开聊天框进行创作
    toggleChat();
    // 切回 dashboard（避免空白页）
    if (page === 'create') go('dashboard');
}

async function doGenerate(e) {
    e.preventDefault();
    closeM('modal-ai');
    // 确保在 dashboard 页面显示结果
    if (page !== 'dashboard') go('dashboard');
    // 等页面渲染后确保 gen-result 容器存在
    await new Promise(r => setTimeout(r, 100));

    const f = e.target;
    const data = {
        platform: f.platform.value,
        content_type: f.content_type.value,
        topic: f.topic.value,
        style: f.style.value,
        image_style: f.image_style.value,
        image_count: parseInt(f.image_count.value),
        keywords: f.keywords.value ? f.keywords.value.split(',').map(s=>s.trim()) : [],
        extra_instructions: f.extra.value || null,
        template_id: f.template_id && f.template_id.value ? parseInt(f.template_id.value) : null,
    };
    // VOD 图片模型
    if (f.image_model && f.image_model.value) {
        const [n, v] = f.image_model.value.split('|');
        data.image_model_name = n;
        data.image_model_version = v || '';
    }
    if (f.image_aspect && f.image_aspect.value) data.aspect_ratio = f.image_aspect.value;
    // VOD 视频模型
    if (data.content_type === 'video') {
        data.generate_video = true;
        if (f.video_model && f.video_model.value) {
            const [n, v] = f.video_model.value.split('|');
            data.video_model_name = n;
            data.video_model_version = v || '';
        }
        if (f.video_duration && f.video_duration.value) data.duration = parseInt(f.video_duration.value);
        if (f.video_aspect && f.video_aspect.value) data.aspect_ratio = f.video_aspect.value;
    }

    // 引用素材：把素材 URL 拼到 extra_instructions（后端解析 image_ref_url:/video_ref_url:）
    const refUrl = f.ref_asset_url && f.ref_asset_url.value;
    const refType = f.ref_asset_type && f.ref_asset_type.value;
    if (refUrl) {
        const absUrl = refUrl.startsWith('http') ? refUrl : (location.origin + refUrl);
        const refKey = (refType === 'video') ? 'video_ref_url' : 'image_ref_url';
        const refSeg = `${refKey}:${absUrl}`;
        data.extra_instructions = (data.extra_instructions || '').trim();
        data.extra_instructions = data.extra_instructions ? `${data.extra_instructions} | ${refSeg}` : refSeg;
    }

    // 直接使用素材库素材作为内容配图/视频（跳过 AI 生图/生视频）
    const contentImages = f.content_asset_images ? JSON.parse(f.content_asset_images.value || '[]') : [];
    const contentVideo = f.content_asset_video ? f.content_asset_video.value : '';
    if (contentImages.length > 0 || contentVideo) {
        if (contentVideo) {
            data.prefill_video_url = contentVideo;
            data.content_type = 'video';
            data.generate_video = true;  // 后端通过 prefill_video_url 判断跳过
        }
        if (contentImages.length > 0) {
            data.prefill_images = contentImages;
        }
    }

    // 从素材库直接发帖的预填素材（旧路径，保留兼容）
    let prefillAsset = null;
    try { prefillAsset = JSON.parse(sessionStorage.getItem('direct_post_asset') || 'null'); } catch(e) {}
    if (prefillAsset) {
        sessionStorage.removeItem('direct_post_asset');
        if (prefillAsset.video_url) {
            data.prefill_video_url = prefillAsset.video_url;
        }
        if (prefillAsset.images && prefillAsset.images.length > 0) {
            data.prefill_images = prefillAsset.images;
        }
    }

    const box = document.getElementById('gen-result');
    if (box) box.innerHTML = '<div class="card" style="text-align:center"><div class="spinner"></div><p style="color:var(--text-muted);font-size:13px">AI 正在生成内容，请稍候...</p></div>';

    try {
        const r = await $post('/ai/generate', data, {timeout: 480000});
        if (box) box.innerHTML = `
            <div class="card" style="border-color:rgba(16,185,129,0.3)">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;color:var(--success);font-weight:700;font-size:14px">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                    生成成功
                </div>
                <div style="background:var(--bg-input);padding:18px;border-radius:var(--radius-sm);border:1px solid var(--border);margin-bottom:16px">
                    <h4 style="font-size:15px;margin-bottom:10px;font-weight:700">${r.title}</h4>
                    <p style="white-space:pre-wrap;color:var(--text-secondary);font-size:13px;line-height:1.75">${r.body}</p>
                </div>
                <div style="margin-bottom:16px">${r.tags.map(t=>`<span class="badge badge-info" style="margin-right:6px">#${t}</span>`).join('')}</div>
                <div style="display:flex;gap:10px">
                    <button class="btn btn-primary" onclick="doPub(${r.content_id})">立即发布</button>
                    <button class="btn btn-outline" onclick="go('contents')">去编辑</button>
                </div>
            </div>`;
        toast('内容生成成功', 'ok');
    } catch(err) {
        if (box) box.innerHTML = `<div class="card" style="border-color:rgba(239,68,68,0.3)"><p style="color:var(--danger);font-size:13px">生成失败：${err.message}</p></div>`;
    }
}

// === 发布日历 ===
function pgCal(el) {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    const days = new Date(y, m+1, 0).getDate(), first = new Date(y, m, 1).getDay();
    const mNames = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
    let cells = ['日','一','二','三','四','五','六'].map(x => `<div class="cal-head">${x}</div>`).join('');
    for (let i=0;i<first;i++) cells += '<div class="cal-cell"></div>';
    for (let i=1;i<=days;i++) cells += `<div class="cal-cell ${i===d?'today':''}">${i}</div>`;

    el.innerHTML = `
        <div class="page-header">
            <div><h2>发布日历</h2><p class="desc">${y}年 ${mNames[m]} — 统一管理发布排期</p></div>
            <button class="btn btn-primary btn-lg" onclick="toggleChat()">+ 排期发布</button>
        </div>
        <div class="card"><div class="cal-grid">${cells}</div></div>`;
}

// === 账号中心 ===
async function pgAccounts(el) {
    el.innerHTML = '<div class="spinner"></div>';
    try { S.accounts = await $get('/accounts'); } catch(e) { S.accounts = []; }

    // 并发拉每个账号的登录状态
    const loginStatus = {};
    await Promise.all(S.accounts.map(async a => {
        try {
            const r = await fetch(API + `/accounts/${a.id}/login/check`, { method: 'POST', headers: _authHeaders() });
            const d = await r.json();
            loginStatus[a.id] = d;
        } catch(e) { loginStatus[a.id] = { logged_in: false, message: '检查失败' }; }
    }));

    // 按平台分组
    const grouped = {};
    S.accounts.forEach(a => {
        if (!grouped[a.platform]) grouped[a.platform] = [];
        grouped[a.platform].push(a);
    });

    el.innerHTML = `
        <div class="page-header">
            <div><h2>账号中心</h2><p class="desc">管理多平台多账号 · 每个平台可绑定多个账号 · 「活跃」账号用于一键发布</p></div>
            <button class="btn btn-primary btn-lg" onclick="openM('modal-login')">+ 添加账号</button>
        </div>
        <div style="margin-bottom:32px">
            ${['xiaohongshu','douyin','wechat_channel'].map(plat => {
                const accts = grouped[plat] || [];
                const logoCls = plat==='xiaohongshu'?'plogo-xhs':plat==='douyin'?'plogo-dy':'plogo-wx';
                const platUrl = plat==='xiaohongshu'?'https://creator.xiaohongshu.com':plat==='douyin'?'https://creator.douyin.com':'https://channels.weixin.qq.com';
                return `
                <div class="card" style="margin-bottom:16px">
                    <div class="card-title" style="margin-bottom:12px">
                        <span class="plogo ${logoCls}" style="width:24px;height:24px;display:inline-block;vertical-align:middle"></span>
                        <span style="margin-left:8px">${pName(plat)}</span>
                        <span class="badge badge-success" style="margin-left:8px;font-size:10px">已支持</span>
                        <a href="${platUrl}" target="_blank" rel="noopener" style="margin-left:8px;font-size:11px;color:var(--fire-1);text-decoration:none;display:inline-flex;align-items:center;gap:3px" title="打开${pName(plat)}创作者平台">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                            官网
                        </a>
                        <span style="flex:1"></span>
                        <span style="font-size:11px;color:var(--text-muted)">${accts.length} 个账号</span>
                    </div>
                    ${accts.length ? accts.map(a => {
                        const st = loginStatus[a.id] || {};
                        const ok = st.logged_in;
                        const loginBadge = ok
                            ? `<span class="badge badge-success" style="font-size:10px">✅ 已登录</span>`
                            : `<span class="badge badge-warning" style="font-size:10px">⚠️ 未登录</span>`;
                        const activeBadge = a.is_active
                            ? `<span class="badge" style="font-size:10px;background:rgba(255,107,53,0.15);color:var(--fire-1)">当前活跃</span>`
                            : `<span class="badge badge-gray" style="font-size:10px">未激活</span>`;
                        return `
                        <div style="display:flex;align-items:center;gap:12px;padding:10px;border:1px solid ${a.is_active?'var(--fire-1)':'var(--border)'};border-radius:10px;margin-bottom:8px;background:${a.is_active?'rgba(255,107,53,0.03)':'transparent'}">
                            <div style="flex:1;min-width:0">
                                <div style="font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px">
                                    ${escapeHtml(a.account_name)}
                                    ${activeBadge}
                                    ${loginBadge}
                                </div>
                                <div style="font-size:11px;color:var(--text-muted);margin-top:2px">ID: ${a.account_id || '-'} · 添加于 ${new Date(a.created_at).toLocaleDateString('zh-CN')}</div>
                            </div>
                            <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap">
                                ${!a.is_active ? `<button class="btn btn-sm btn-primary" onclick="setAccountActive(${a.id})">设为活跃</button>` : ''}
                                <button class="btn btn-sm ${ok?'btn-outline':'btn-primary'}" onclick="scanLogin(${a.id})">${ok?'重登':'扫码'}</button>
                                <button class="btn btn-sm btn-outline" onclick="renameAccount(${a.id},'${escapeHtml(a.account_name)}')">改名</button>
                                <button class="btn btn-sm" style="color:var(--danger);border:1px solid rgba(239,68,68,0.3);background:transparent" onclick="deleteAccount(${a.id},'${escapeHtml(a.account_name)}')">删除</button>
                            </div>
                        </div>`;
                    }).join('') : `<p style="font-size:12px;color:var(--text-muted);padding:10px">暂无账号，点右上角「添加账号」</p>`}
                </div>`;
            }).join('')}
            ${(() => {
                // 个人网站分组（账密型，无需扫码）
                const accts = grouped['personal_website'] || [];
                return `
                <div class="card" style="margin-bottom:16px">
                    <div class="card-title" style="margin-bottom:12px">
                        <span class="plogo plogo-web" style="width:24px;height:24px;display:inline-block;vertical-align:middle"></span>
                        <span style="margin-left:8px">个人网站</span>
                        <span class="badge badge-success" style="margin-left:8px;font-size:10px">已支持</span>
                        <span style="flex:1"></span>
                        <span style="font-size:11px;color:var(--text-muted)">${accts.length} 个账号</span>
                    </div>
                    ${accts.length ? accts.map(a => {
                        const cfg = a.config || {};
                        const activeBadge = a.is_active
                            ? `<span class="badge" style="font-size:10px;background:rgba(255,107,53,0.15);color:var(--fire-1)">当前活跃</span>`
                            : `<span class="badge badge-gray" style="font-size:10px">未激活</span>`;
                        return `
                        <div style="display:flex;align-items:center;gap:12px;padding:10px;border:1px solid ${a.is_active?'var(--fire-1)':'var(--border)'};border-radius:10px;margin-bottom:8px;background:${a.is_active?'rgba(255,107,53,0.03)':'transparent'}">
                            <div style="flex:1;min-width:0">
                                <div style="font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px">
                                    ${escapeHtml(a.account_name)} ${activeBadge}
                                    <span class="badge badge-success" style="font-size:10px">🔑 账密已配置</span>
                                </div>
                                <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${escapeHtml(cfg.site_url||'-')} · ${escapeHtml(cfg.api_type||'wordpress')} · 用户 ${escapeHtml(cfg.username||'-')}</div>
                            </div>
                            <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap">
                                ${!a.is_active ? `<button class="btn btn-sm btn-primary" onclick="setAccountActive(${a.id})">设为活跃</button>` : ''}
                                <button class="btn btn-sm btn-outline" onclick="editWebsiteAccount(${a.id})">编辑</button>
                                <button class="btn btn-sm" style="color:var(--danger);border:1px solid rgba(239,68,68,0.3);background:transparent" onclick="deleteAccount(${a.id},'${escapeHtml(a.account_name)}')">删除</button>
                            </div>
                        </div>`;
                    }).join('') : `<p style="font-size:12px;color:var(--text-muted);padding:10px">暂无个人网站账号，点右上角「添加账号」→ 选「个人网站」，填网站地址+用户名+密码</p>`}
                </div>`;
            })()}
        </div>
        <div class="card">
            <div class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4"/></svg>
                支持平台
            </div>
            <div class="grid-3">
                <div class="pfeature">
                    <div class="picon" style="background:rgba(255,36,66,0.08);display:flex;align-items:center;justify-content:center"><span class="plogo plogo-xhs" style="width:36px;height:36px;display:inline-block"></span></div>
                    <h4>小红书</h4>
                    <p>图文 / 视频笔记</p>
                    <span class="badge badge-success">已支持 · 扫码登录</span>
                </div>
                <div class="pfeature">
                    <div class="picon" style="background:rgba(0,0,0,0.08);display:flex;align-items:center;justify-content:center"><span class="plogo plogo-dy" style="width:36px;height:36px;display:inline-block"></span></div>
                    <h4>抖音</h4>
                    <p>短视频 / 图文</p>
                    <span class="badge badge-success">已支持 · 扫码登录</span>
                </div>
                <div class="pfeature">
                    <div class="picon" style="background:rgba(7,193,96,0.08);display:flex;align-items:center;justify-content:center"><span class="plogo plogo-wx" style="width:36px;height:36px;display:inline-block"></span></div>
                    <h4>微信视频号</h4>
                    <p>短视频 / 图文</p>
                    <span class="badge badge-success">已支持 · 扫码登录</span>
                </div>
                <div class="pfeature">
                    <div class="picon" style="background:rgba(99,102,241,0.08);display:flex;align-items:center;justify-content:center"><span class="plogo plogo-web" style="width:36px;height:36px;display:inline-block"></span></div>
                    <h4>个人网站</h4>
                    <p>博客 / 文章发布</p>
                    <span class="badge badge-success">已支持 · API 发布</span>
                </div>
            </div>
        </div>`;
}

// === 自动化任务 ===
async function pgTasks(el) {
    el.innerHTML = '<div class="spinner"></div>';
    try { S.tasks = await $get('/tasks?active_only=false'); } catch(e) { S.tasks = []; }
    try { S.accounts = await $get('/accounts'); } catch(e) { S.accounts = []; }
    el.innerHTML = `
        <div class="page-header">
            <div><h2>自动化任务</h2><p class="desc">配置定时内容生成与自动发布 · 共 ${S.tasks.length} 个任务 · 后台调度每 60 秒扫描一次</p></div>
            <div style="display:flex;gap:8px">
                <button class="btn btn-outline" onclick="recomputeNext()">重算下次时间</button>
                <button class="btn btn-primary btn-lg" onclick="openTaskModal()">+ 新建任务</button>
            </div>
        </div>
        <div class="card" style="padding:0;overflow:hidden">
            <table>
                <thead><tr><th>任务名称</th><th>平台</th><th>调度规则</th><th>主题</th><th>图片模型</th><th>自动发布</th><th>上次执行</th><th>下次执行</th><th>次数</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                    ${S.tasks.length ? S.tasks.map(t => {
                        const errHtml = t.last_error ? `<div style="margin-top:4px;font-size:11px;color:var(--danger);max-width:220px;white-space:normal;line-height:1.4" title="${escapeHtml(t.last_error)}">⚠ ${escapeHtml(t.last_error.substring(0,60))}${t.last_error.length>60?'...':''}</div>` : '';
                        const autoPub = (t.ai_config||{}).auto_publish === true;
                        const boundIds = t.account_ids || (t.account_id ? [t.account_id] : []);
                        const boundAccs = boundIds.map(aid => (S.accounts||[]).find(a=>a.id===aid)).filter(Boolean);
                        const accListHtml = boundAccs.length ? `<div style="font-size:10px;color:var(--text-muted);margin-top:2px">${boundAccs.map(a=>`<span class="plogo ${pLogo(a.platform)}" style="width:12px;height:12px;display:inline-block;vertical-align:middle"></span> ${escapeHtml(a.account_name||a.nickname||'')}`).join(' · ')}</div>` : '';
                        const autoPubHtml = autoPub ? `<span style="color:var(--success);font-weight:600">✓ 自动发布</span>${accListHtml}` : `<span style="color:var(--text-muted)">仅生成</span>`;
                        return `<tr>
                        <td style="font-weight:600">${escapeHtml(t.name)}${errHtml}</td>
                        <td><span class="ptag ptag-${pTag(t.platform)}">${pName(t.platform)}</span></td>
                        <td><code style="font-size:11px;background:var(--bg-input);padding:3px 8px;border-radius:5px;color:var(--fire-3)">${t.cron_expression||'一次性'}</code></td>
                        <td style="font-size:12px;color:var(--text-secondary);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml((t.ai_config||{}).topic||'-')}</td>
                        <td style="font-size:11px;color:var(--text-muted)">${(()=>{const c=t.ai_config||{};const isV=t.content_type==='video';const n=isV?c.video_model_name:c.image_model_name;const v=isV?c.video_model_version:c.image_model_version;const dur=isV&&c.duration?c.duration+'s':'';return n?`<span style="background:var(--bg-input);padding:2px 6px;border-radius:4px;font-size:10px">${n}${v?'/'+v:''}${dur?' · '+dur:''}</span>`:'<span style="color:var(--text-muted)">默认</span>'})()}</td>
                        <td style="font-size:11px">${autoPubHtml}</td>
                        <td style="font-size:11px;color:var(--text-muted)">${t.last_run_at?new Date(t.last_run_at).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'-'}</td>
                        <td style="font-size:11px;color:var(--text-muted)">${t.next_run_at?new Date(t.next_run_at).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'-'}</td>
                        <td style="font-size:12px">${t.run_count||0}</td>
                        <td><span class="badge ${t.is_active?'badge-success':'badge-gray'}">${t.is_active?'运行中':'已暂停'}</span></td>
                        <td style="white-space:nowrap">
                            <button class="btn btn-sm btn-primary" onclick="runTaskNow(${t.id})">立即执行</button>
                            <button class="btn btn-sm btn-outline" onclick="openTaskModal(${t.id})">编辑</button>
                            <button class="btn btn-sm btn-outline" onclick="togTask(${t.id},${!t.is_active})">${t.is_active?'暂停':'启用'}</button>
                            <button class="btn btn-sm" style="color:var(--danger);border:1px solid rgba(239,68,68,0.3);background:transparent" onclick="delTask(${t.id})">删除</button>
                        </td>
                    </tr>`;
                    }).join('') : '<tr><td colspan="11" style="text-align:center;padding:50px;color:var(--text-muted)">暂无定时任务<br><span style="font-size:12px;margin-top:8px;display:inline-block">点击右上角「新建任务」开始自动化</span></td></tr>'}
                </tbody>
            </table>
        </div>`;
}

async function runTaskNow(id) {
    if (!confirm('立即执行这个任务？将会生成内容并自动发布')) return;
    toast('任务执行中，预计 30-60 秒...', 'ok');
    try {
        const r = await $post(`/tasks/${id}/run`, {});
        if (r.success) {
            toast(`✅ 执行成功，生成《${r.title||''}》`, 'ok');
        } else {
            toast(`❌ ${r.error||r.last_error||'执行失败'}`, 'err');
        }
        pgTasks(document.getElementById('app'));
    } catch(e) {
        toast('执行失败：' + e.message, 'err');
    }
}

async function recomputeNext() {
    try {
        const r = await $post('/tasks/recompute-next-run', {});
        toast(`已更新 ${r.updated} 个任务的下次执行时间`, 'ok');
        pgTasks(document.getElementById('app'));
    } catch(e) { toast('重算失败：'+e.message, 'err'); }
}

function toggleSchedule(val) {
    document.getElementById('cron-group').style.display = val === 'recurring' ? '' : 'none';
    document.getElementById('once-group').style.display = val === 'once' ? '' : 'none';
}

function setCron(expr) {
    document.querySelector('[name=cron_expression]').value = expr;
}

async function openTaskModal(id) {
    const form = document.getElementById('form-task');
    form.reset();
    document.getElementById('cron-group').style.display = '';
    document.getElementById('once-group').style.display = 'none';

    // 每次打开任务弹窗都重新加载账号列表（确保新绑定的账号可见）
    try { S.accounts = await $get('/accounts'); } catch(e) { S.accounts = []; }

    let taskPlatform = '';

    if (id) {
        // 编辑模式：加载数据
        const t = S.tasks.find(x => x.id === id);
        if (!t) return;
        document.getElementById('task-modal-title').textContent = '编辑任务：' + t.name;
        form.id.value = t.id;
        form.name.value = t.name || '';
        form.platform.value = t.platform || 'xiaohongshu';
        taskPlatform = t.platform || 'xiaohongshu';
        form.content_type.value = t.content_type || 'image_text';
        form.schedule_type.value = t.schedule_type || 'recurring';
        toggleSchedule(t.schedule_type || 'recurring');
        form.cron_expression.value = t.cron_expression || '0 9 * * *';
        const cfg = t.ai_config || {};
        form.ai_topic.value = cfg.topic || '';
        form.ai_style.value = cfg.style || 'casual';
        form.ai_image_style.value = cfg.image_style || 'photo';
        form.ai_image_count.value = String(cfg.image_count || 1);
        form.ai_image_resolution.value = cfg.resolution || '';
        // 回填图片模型
        if (cfg.image_model_name) {
            const modelVal = cfg.image_model_name + (cfg.image_model_version ? '|' + cfg.image_model_version : '');
            const opts = form.ai_image_model.options;
            let matched = false;
            for (let i = 0; i < opts.length; i++) { if (opts[i].value === modelVal) { form.ai_image_model.value = modelVal; matched = true; break; } }
            if (!matched) form.ai_image_model.value = '';
        } else {
            form.ai_image_model.value = '';
        }
        form.ai_keywords.value = (cfg.keywords || []).join(',');
        form.ai_extra.value = cfg.extra_instructions || '';
        form.auto_publish.checked = cfg.auto_publish === true;

        // 回填视频模型
        if (cfg.video_model_name) {
            const vModelVal = cfg.video_model_name + (cfg.video_model_version ? '|' + cfg.video_model_version : '');
            const vOpts = form.ai_video_model.options;
            let vMatched = false;
            for (let i = 0; i < vOpts.length; i++) { if (vOpts[i].value === vModelVal) { form.ai_video_model.value = vModelVal; vMatched = true; break; } }
            if (!vMatched) form.ai_video_model.value = '';
        } else {
            form.ai_video_model.value = '';
        }
        if (cfg.duration) form.ai_video_duration.value = String(cfg.duration);
        if (cfg.video_aspect) form.ai_video_aspect.value = cfg.video_aspect;

        // 根据内容类型切换图片/视频模型行
        toggleTaskContentType(t.content_type || 'image_text');

        // 填充账号并回填绑定状态
        _fillTaskAccounts(taskPlatform, t.account_ids || (t.account_id ? [t.account_id] : []));
    } else {
        document.getElementById('task-modal-title').textContent = '创建自动化任务';
        form.id.value = '';
        form.auto_publish.checked = false;

        // 新建模式：智能选择默认平台——取用户第一个账号的平台，避免默认小红书但用户只有抖音账号的情况
        const userPlatforms = [...new Set((S.accounts || []).map(a => a.platform))];
        taskPlatform = userPlatforms.length > 0 ? userPlatforms[0] : 'xiaohongshu';
        form.platform.value = taskPlatform;

        // 新建模式默认图文
        toggleTaskContentType('image_text');

        _fillTaskAccounts(taskPlatform, []);
    }
    openM('modal-task');
}

// 切换任务弹窗中的图文/视频模型行
function toggleTaskContentType(ct) {
    const imgRow = document.getElementById('task-image-opts-row');
    const vidRow = document.getElementById('task-video-opts-row');
    if (!imgRow || !vidRow) return;
    if (ct === 'video') {
        imgRow.style.display = 'none';
        vidRow.style.display = '';
    } else {
        imgRow.style.display = '';
        vidRow.style.display = 'none';
    }
}

// 根据选中的视频模型更新时长选项
function updateTaskVideoDuration() {
    const sel = document.querySelector('#form-task select[name="ai_video_model"]');
    const durSel = document.querySelector('#form-task select[name="ai_video_duration"]');
    if (!sel || !durSel) return;
    const opt = sel.selectedOptions[0];
    if (!opt || !opt.dataset.durations) return;
    const durations = opt.dataset.durations.split(',').map(Number);
    const curVal = durSel.value;
    durSel.innerHTML = durations.map(d => `<option value="${d}"${d == curVal ? ' selected' : ''}>${d}s</option>`).join('');
}

// 填充任务绑定账号列表（显示全部账号，每个标注平台，支持跨平台多选）
function _fillTaskAccounts(platform, selectedIds) {
    const accList = document.getElementById('task-account-list');
    const all = S.accounts || [];
    accList.innerHTML = all.length ? all.map(a => `
        <label style="display:flex;align-items:center;gap:10px;padding:6px 8px;border-radius:6px;cursor:pointer" onmouseover="this.style.background='var(--bg-input)'" onmouseout="this.style.background='transparent'">
            <input type="checkbox" class="task-acc-cb" value="${a.id}" ${selectedIds.includes(a.id) ? 'checked' : ''} style="accent-color:var(--fire-1)">
            <span class="plogo ${pLogo(a.platform)}" style="width:20px;height:20px;display:inline-block;flex-shrink:0"></span>
            <div style="flex:1">
                <span style="font-size:13px">${escapeHtml(a.account_name||a.nickname||'账号'+a.id)}</span>
                <span class="badge badge-gray" style="font-size:10px;margin-left:4px">${pName(a.platform)}</span>
            </div>
        </label>
    `).join('') : '<p style="font-size:12px;color:var(--text-muted);padding:8px">暂无可用账号，去「账号中心」添加</p>';
}

async function saveTask(e) {
    e.preventDefault();
    const f = e.target;
    // 收集多选账号
    const selectedAccIds = [...document.querySelectorAll('.task-acc-cb:checked')].map(cb => parseInt(cb.value));
    const data = {
        name: f.name.value,
        platform: f.platform.value,
        account_ids: selectedAccIds.length ? selectedAccIds : null,
        content_type: f.content_type.value,
        schedule_type: f.schedule_type.value,
        cron_expression: f.schedule_type.value === 'recurring' ? f.cron_expression.value : null,
        scheduled_at: f.schedule_type.value === 'once' ? f.scheduled_at.value : null,
        ai_config: {
            topic: f.ai_topic.value,
            style: f.ai_style.value,
            image_count: parseInt(f.ai_image_count.value) || 1,
            image_style: f.ai_image_style ? f.ai_image_style.value : 'photo',
            resolution: f.ai_image_resolution.value || null,
            image_model_name: f.ai_image_model.value ? f.ai_image_model.value.split('|')[0] : null,
            image_model_version: f.ai_image_model.value ? (f.ai_image_model.value.split('|')[1] || '') : null,
            video_model_name: f.ai_video_model.value ? f.ai_video_model.value.split('|')[0] : null,
            video_model_version: f.ai_video_model.value ? (f.ai_video_model.value.split('|')[1] || '') : null,
            duration: f.ai_video_duration.value ? parseInt(f.ai_video_duration.value) : null,
            video_aspect: f.ai_video_aspect.value || null,
            aspect_ratio: f.ai_video_aspect.value || null,  // 与聊天面板一致，scheduler_service 的 extra_parts 会读取
            keywords: f.ai_keywords.value ? f.ai_keywords.value.split(',').map(s=>s.trim()).filter(Boolean) : [],
            extra_instructions: f.ai_extra.value || null,
            auto_publish: f.auto_publish.checked,
        }
    };
    const id = f.id.value;
    try {
        if (id) {
            await $put('/tasks/' + id, data);
            toast('任务已更新', 'ok');
        } else {
            await $post('/tasks', data);
            toast('任务已创建', 'ok');
        }
        closeM('modal-task');
        pgTasks(document.getElementById('app'));
    } catch(err) {
        toast('保存失败：' + err.message, 'err');
    }
}

async function delTask(id) {
    if (!confirm('确定删除这个任务吗？')) return;
    try {
        await $del(`/tasks/${id}`);
        toast('已删除', 'ok');
        pgTasks(document.getElementById('app'));
    } catch(err) { toast(err.message, 'err'); }
}

// === 素材库 ===
let _mediaFilter = 'all'; // all / image / video / audio
let _mediaKw = '';

async function pgMedia(el) {
    el.innerHTML = '<div class="spinner"></div>';
    let assets = [];
    const params = new URLSearchParams();
    params.set('limit', '500');
    if (_mediaKw) params.set('keyword', _mediaKw);
    try { assets = await $get('/media?' + params.toString()); } catch(e) { assets = []; }
    let list = assets;
    if (_mediaFilter === 'image' || _mediaFilter === 'video' || _mediaFilter === 'audio') list = assets.filter(a => a.file_type === _mediaFilter);

    el.innerHTML = `
        <div class="page-header">
            <div><h2>素材库</h2><p class="desc">所有上传/解析的图片视频音频统一存放 · 支持删除 / 排序</p></div>
            <button class="btn btn-primary btn-lg" onclick="document.getElementById('up').click()">上传素材</button>
            <input type="file" id="up" style="display:none" accept="image/*,video/*,audio/*" multiple onchange="doUpload(event)">
        </div>

        <!-- VS 模型真人素材库（活体认证 + 已验证素材） -->
        <div id="vs-material-panel" style="background:linear-gradient(135deg,rgba(46,196,182,0.08),rgba(34,211,238,0.04));border:1px solid var(--border);border-radius:10px;padding:18px;margin-bottom:18px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
                <span style="font-size:18px">🪪</span>
                <h3 style="margin:0;font-size:15px;font-weight:700">VS 模型真人素材库</h3>
                <span style="font-size:11px;color:var(--text-muted)">用真人照片生成视频需先完成活体认证 · <a href="javascript:void(0)" onclick="vsShowHelp()" style="color:var(--accent)">查看流程</a></span>
                <div style="margin-left:auto;display:flex;gap:8px">
                    <button class="btn btn-outline" style="font-size:12px" onclick="vsStartLiveness()">🪪 发起活体认证</button>
                    <button class="btn btn-primary" style="font-size:12px" onclick="vsCreateMaterialDialog()">＋ 创建真人素材</button>
                </div>
            </div>
            <div id="vs-material-list" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">
                <div style="color:var(--text-muted);font-size:12px;padding:20px;text-align:center;width:100%">点击右上角「创建真人素材」开始</div>
            </div>
        </div>

        <div style="display:flex;gap:8px;align-items:center;margin-bottom:14px">
            <input id="media-search-input" type="text" placeholder="🔍 搜索素材标题/标签/分类..." value="${escapeHtml(_mediaKw)}"
                style="flex:1;padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13px"
                onkeydown="if(event.key==='Enter'){_mediaKw=this.value.trim();pgMedia(document.getElementById('app'));}">
            <button class="btn btn-primary" onclick="_mediaKw=document.getElementById('media-search-input').value.trim();pgMedia(document.getElementById('app'))">搜索</button>
            ${_mediaKw ? `<button class="btn btn-outline" onclick="_mediaKw='';pgMedia(document.getElementById('app'))">清除</button>` : ''}
        </div>

        <!-- 视频去水印工具 -->
        <div style="background:linear-gradient(135deg,rgba(255,107,53,0.06),rgba(255,77,26,0.03));border:1px solid var(--border);border-radius:10px;padding:18px;margin-bottom:18px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
                <span style="font-size:18px">✂️</span>
                <h3 style="margin:0;font-size:15px;font-weight:700">视频解析 · 去水印 + 提文案</h3>
                <span style="font-size:11px;color:var(--text-muted)">支持小红书 / 抖音</span>
            </div>
            <p style="color:var(--text-muted);font-size:12px;margin-bottom:10px">粘贴分享链接（含 https 即可，可直接粘贴 App 复制的整段分享文字）</p>
            <div style="display:flex;gap:8px;align-items:flex-start">
                <textarea id="parse-link-input" rows="2" style="flex:1;padding:10px;border:1px solid var(--border);border-radius:6px;font-size:13px;resize:vertical" placeholder="例: 7.99 复制打开抖音，看看【xxx的作品】https://v.douyin.com/abcd/  或  https://www.xiaohongshu.com/explore/xxxx"></textarea>
                <button class="btn btn-primary" onclick="doParseLink()" id="parse-btn" style="white-space:nowrap">🔍 解析</button>
            </div>
            <div id="parse-result" style="margin-top:12px"></div>
        </div>

        <!-- 视频拼接工具 -->
        <div style="background:linear-gradient(135deg,rgba(139,92,246,0.06),rgba(99,102,241,0.03));border:1px solid var(--border);border-radius:10px;padding:18px;margin-bottom:18px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
                <span style="font-size:18px">🎞️</span>
                <h3 style="margin:0;font-size:15px;font-weight:700">视频拼接 · 多片段合成长视频</h3>
                <span style="font-size:11px;color:var(--text-muted)">从素材库选择视频片段，一键拼接</span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
                <button class="btn btn-primary" style="font-size:12px;background:linear-gradient(135deg,#8b5cf6,#6366f1)" onclick="showConcatPicker()">📂 选择视频片段</button>
                <select id="concat-resolution" style="padding:6px 10px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                    <option value="720p" selected>720p 标准</option>
                    <option value="1080p">1080p 高清</option>
                    <option value="480p">480p 流畅</option>
                    <option value="original">原始分辨率</option>
                </select>
                <select id="concat-transition" style="padding:6px 10px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                    <option value="none" selected>无转场（硬切）</option>
                    <option value="fade">淡入淡出</option>
                    <option value="black">黑场过渡</option>
                </select>
                <label style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--text-muted)"><input id="concat-mute" type="checkbox"> 静音拼接</label>
            </div>
            <div id="concat-clips-area" style="min-height:40px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="color:var(--text-muted);font-size:12px">点击「选择视频片段」从素材库添加视频</span>
            </div>
            <div style="margin-top:10px;display:flex;gap:8px;align-items:center">
                <button class="btn btn-primary" id="concat-go-btn" style="font-size:13px;background:linear-gradient(135deg,#8b5cf6,#6366f1);opacity:0.5;pointer-events:none" onclick="doVideoConcat()">🎬 开始拼接</button>
                <span id="concat-status" style="font-size:12px;color:var(--text-muted)"></span>
            </div>
        </div>

        <div class="tabs" style="margin-bottom:14px">
            ${[['all','全部'],['image','图片'],['video','视频'],['audio','音频']].map(([k,n]) =>
                `<div class="tab ${_mediaFilter===k?'active':''}" onclick="_mediaFilter='${k}';pgMedia(document.getElementById('app'))">${n}</div>`
            ).join('')}
        </div>

        ${list.length === 0 ? `
            <div class="empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
                <h3>${_mediaFilter==='all'?'素材库为空':'此分类下暂无内容'}</h3>
                <p>上传图片视频音频，或在上方解析视频链接来收集素材</p>
            </div>
        ` : `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px">
                ${list.map(a => _renderAssetCard(a)).join('')}
            </div>
        `}`;
    // 加载 VS 模型真人素材列表（独立请求，不阻塞素材库渲染）
    if (typeof vsRefreshMaterialList === 'function') vsRefreshMaterialList();
}

function _renderAssetCard(a) {
    let url = a.file_path || '';
    // 兼容旧数据：绝对路径转 web URL
    if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) {
        url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
    }
    const isVideo = a.file_type === 'video';
    const isAudio = a.file_type === 'audio';
    const isImg = a.file_type === 'image' || (!isVideo && !isAudio);
    const sizeMB = a.file_size ? (a.file_size / 1024 / 1024).toFixed(1) + ' MB' : '';
    return `
    <div data-asset-id="${a.id}" style="border:1px solid var(--border);border-radius:10px;background:#fff;overflow:hidden;display:flex;flex-direction:column;position:relative">
        <div style="aspect-ratio:1.2;background:#f5f5f5;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer" onclick="_previewAsset(${a.id})">
            ${isVideo
                ? `<video src="${url}" muted loop playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover" onmouseover="this.play()" onmouseout="this.pause()"></video>`
                : isAudio
                    ? `<div style="font-size:48px">🎵</div>`
                    : `<img src="${url}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none';this.parentElement.innerHTML='<div style=&quot;font-size:48px&quot;>🖼️</div>'">`}
        </div>
        <div style="padding:10px;display:flex;flex-direction:column;gap:6px;flex:1">
            <div style="font-size:13px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(a.title||a.name)}">${escapeHtml(a.title || a.name)}</div>
            <div style="font-size:10px;color:var(--text-muted);display:flex;gap:6px;flex-wrap:wrap">
                <span style="padding:1px 6px;background:#f0f0f0;border-radius:3px">${(a.file_type||'?').toUpperCase()}</span>
                ${a.badge ? `<span style="padding:1px 6px;background:#fff5f0;color:var(--accent);border-radius:3px">${escapeHtml(a.badge)}</span>` : ''}
                ${sizeMB ? `<span>${sizeMB}</span>` : ''}
            </div>
            <div style="display:flex;gap:4px;margin-top:auto;flex-wrap:wrap">
                <button class="btn btn-sm btn-primary" style="flex:1;padding:4px 8px;font-size:11px;background:linear-gradient(135deg,#ff6b35,#ff4d1a);border:none;color:#fff" onclick="useAssetForCreate(${a.id})" title="用此素材到 AI 创作中心">✨ 创作</button>
                <button class="btn btn-sm btn-primary" style="flex:1;padding:4px 8px;font-size:11px;background:linear-gradient(135deg,#3b82f6,#1d4ed8);border:none;color:#fff" onclick="directPostFromAsset(${a.id})" title="直接用此素材发布帖子">🚀 发帖</button>
                <button class="btn btn-sm" style="padding:4px 8px;font-size:11px;border:1px solid var(--border);background:#fff" onclick="editAsset(${a.id})">改</button>
                <button class="btn btn-sm" style="padding:4px 8px;font-size:11px;color:#d32f2f;border:1px solid #ffd6d6;background:#fff" onclick="delAsset(${a.id})">删</button>
            </div>
        </div>
    </div>`;
}

async function _previewAsset(id) {
    try {
        const all = await $get('/media?limit=500');
        const a = all.find(x => x.id === id);
        if (!a) return;
        const url = a.file_path;
        const isVideo = a.file_type === 'video';
        const isAudio = a.file_type === 'audio';
        const html = `
        <div class="modal" style="max-width:760px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
                <h3 style="margin:0;font-size:17px">${escapeHtml(a.title || a.name)}</h3>
                <button onclick="closeM('modal-asset')" style="background:none;border:none;font-size:22px;cursor:pointer;color:#999">×</button>
            </div>
            <div style="background:#000;border-radius:6px;overflow:hidden;display:flex;justify-content:center;max-height:65vh">
                ${isVideo
                    ? `<video src="${url}" controls autoplay style="max-width:100%;max-height:65vh"></video>`
                    : isAudio
                        ? `<audio src="${url}" controls autoplay style="width:100%;margin:20px"></audio>`
                        : `<img src="${url}" style="max-width:100%;max-height:65vh;object-fit:contain">`}
            </div>
            ${a.source_url ? `<div style="font-size:11px;color:var(--text-muted);margin-top:10px">来源链接：<a href="${a.source_url}" target="_blank" style="color:var(--accent)">${escapeHtml(a.source_url.substring(0,80))}...</a></div>` : ''}
            <div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end;flex-wrap:wrap">
                <a href="${url}" download class="btn btn-outline btn-sm">⬇️ 下载到本地</a>
                <button class="btn btn-primary btn-sm" onclick="closeM('modal-asset');useAssetForCreate(${a.id})" style="background:linear-gradient(135deg,#ff6b35,#ff4d1a);border:none">✨ 用此素材去 AI 创作</button>
                <button class="btn btn-sm" onclick="closeM('modal-asset')">关闭</button>
            </div>
        </div>`;
        let dlg = document.getElementById('modal-asset');
        if (!dlg) {
            dlg = document.createElement('div'); dlg.id = 'modal-asset'; dlg.className = 'modal-overlay';
            dlg.onclick = (e) => { if (e.target === dlg) closeM('modal-asset'); };
            document.body.appendChild(dlg);
        }
        dlg.innerHTML = html;
        openM('modal-asset');
    } catch(e) { toast(e.message, 'err'); }
}

async function toggleFeature(id) {
    try {
        await $post('/media/' + id + '/feature', {});
        toast('已切换精选状态', 'ok');
        pgMedia(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

async function editAsset(id) {
    try {
        const all = await $get('/media?limit=500');
        const a = all.find(x => x.id === id);
        if (!a) return;
        const title = prompt('标题', a.title || a.name);
        if (title === null) return;
        const badge = prompt('角标（如 推荐 / 美食 / 治愈）', a.badge || '推荐');
        if (badge === null) return;
        const sortOrder = prompt('排序（数字越小越靠前）', a.sort_order || 0);
        if (sortOrder === null) return;
        await $put('/media/' + id, {
            title: title.trim(),
            badge: badge.trim(),
            sort_order: parseInt(sortOrder) || 0,
        });
        toast('已更新', 'ok');
        pgMedia(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

async function delAsset(id) {
    if (!isAdmin()) { toast('删除素材需管理员权限', 'err'); return; }
    if (!confirm('确定删除？文件也会一起删除。')) return;
    try {
        await $del(`/media/${id}`);
        toast('已删除', 'ok');
        pgMedia(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

// 素材直接发帖：直接创建草稿内容并跳转到内容管理编辑
async function directPostFromAsset(id) {
    try {
        const all = await $get('/media?limit=500');
        const a = all.find(x => x.id === id);
        if (!a) { toast('素材不存在', 'err'); return; }
        let url = a.file_path || '';
        // 转换绝对路径为 web URL
        if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
        const isVideo = a.file_type === 'video';
        // 直接调用 /contents API 创建草稿内容
        const data = {
            title: a.title || a.name || '未命名',
            body: '',
            content_type: isVideo ? 'video' : 'image_text',
            platform: 'xiaohongshu',
            tags: a.tags || [],
            images: isVideo ? [] : [url],
            video_url: isVideo ? url : null,
            status: 'draft'
        };
        const r = await $post('/contents', data);
        toast('✅ 已创建草稿，编辑后可直接发布', 'ok');
        // 跳到内容管理并打开编辑
        page = 'contents';
        historyPush('contents');
        pgContents(document.getElementById('app'));
        setTimeout(() => editContent(r.id), 400);
    } catch(e) { toast('发帖失败：' + e.message, 'err'); }
}

// 使用素材作为 AI 创作的参考素材（图生图 / 图生视频 / 视频参考）
async function useAssetForCreate(id) {
    try {
        const all = await $get('/media?limit=500');
        const a = all.find(x => x.id === id);
        if (!a) { toast('素材不存在', 'err'); return; }
        // 把绝对路径转成 web URL
        let url = a.file_path || '';
        if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) {
            url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
        }
        const isVideo = a.file_type === 'video';
        // 写入 hidden 字段
        window._pendingRefAsset = {
            id: a.id,
            url: url,
            type: isVideo ? 'video' : 'image',
            title: a.title || a.name,
            thumb: url,
        };
        openM('modal-ai');
        // openM 完成后填充
        setTimeout(() => {
            const f = document.getElementById('form-ai');
            if (!f) return;
            // 默认按素材类型预选 content_type
            const ctSel = f.querySelector('select[name="content_type"]');
            if (ctSel) {
                ctSel.value = isVideo ? 'video' : 'image_text';
                ctSel.dispatchEvent(new Event('change'));
            }
            // 主题留空让用户填，或用素材标题预填
            const tInp = f.querySelector('input[name="topic"]');
            if (tInp && !tInp.value) {
                tInp.value = (a.title || '').replace(/[_-]/g, ' ').trim().substring(0, 30);
            }
            _applyRefAssetToForm(window._pendingRefAsset);
            if (tInp) tInp.focus();
        }, 250);
    } catch(e) { toast(e.message, 'err'); }
}

// 把已选的素材渲染到 modal-ai 的"引用素材"区域
function _applyRefAssetToForm(asset) {
    const idHd = document.getElementById('ai-ref-asset-id');
    const urlHd = document.getElementById('ai-ref-asset-url');
    const typeHd = document.getElementById('ai-ref-asset-type');
    const preview = document.getElementById('ai-ref-asset-preview');
    if (!asset) {
        if (idHd) idHd.value = '';
        if (urlHd) urlHd.value = '';
        if (typeHd) typeHd.value = '';
        if (preview) preview.innerHTML = '未引用 · 引用后将作为图生图 / 图生视频的参考素材';
        return;
    }
    if (idHd) idHd.value = asset.id;
    if (urlHd) urlHd.value = asset.url;
    if (typeHd) typeHd.value = asset.type;
    if (preview) {
        const thumbHtml = asset.type === 'video'
            ? `<video src="${asset.thumb}" muted style="width:48px;height:48px;object-fit:cover;border-radius:4px;background:#000"></video>`
            : `<img src="${asset.thumb}" style="width:48px;height:48px;object-fit:cover;border-radius:4px">`;
        preview.innerHTML = `
            <div style="display:flex;align-items:center;gap:10px">
                ${thumbHtml}
                <div style="flex:1;min-width:0">
                    <div style="font-size:12px;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(asset.title || '')}</div>
                    <div style="font-size:10px;color:var(--text-muted)">${asset.type === 'video' ? '🎬 视频参考（用于图生视频/视频转视频）' : '🖼️ 图片参考（用于图生图/图生视频）'}</div>
                </div>
                <button type="button" class="btn btn-sm btn-outline" onclick="_applyRefAssetToForm(null)" style="padding:3px 10px;font-size:11px">移除</button>
            </div>`;
    }
}

// 在 AI 创作 modal 里点"+ 选素材"，弹出选择面板
// mode: 'ref' = 选参考素材（图生图/图生视频），'content' = 选素材直接作为内容配图/视频
window._pickerMode = 'ref'; // 默认模式
window._pickerSelectedIds = []; // content 模式下多选

async function openMediaPicker(mode = 'ref') {
    let assets = [];
    try { assets = await $get('/media?limit=200'); } catch(e) { toast('加载素材失败', 'err'); return; }
    if (!assets.length) {
        toast('素材库为空，请先到素材中心上传或解析视频', 'err');
        go('media');
        return;
    }
    window._pickerMode = mode;
    window._pickerSelectedIds = [];
    const isContentMode = mode === 'content';
    const title = isContentMode ? '选择素材作为内容配图/视频' : '选择素材作为参考';
    const sub = isContentMode ? '可多选 · 选中后将跳过 AI 生图/生视频，仅生成文案' : '选择后将作为图生图 / 图生视频的参考素材';
    const html = `
        <div class="modal" style="max-width:900px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
                <h3 style="margin:0;font-size:17px">${title}</h3>
                <button onclick="closeM('modal-asset-pick')" style="background:none;border:none;font-size:22px;cursor:pointer;color:#999">×</button>
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:12px">${sub}</div>
            <div class="tabs" style="margin-bottom:12px">
                <div class="tab active" onclick="_pickerFilter('all',this)">全部</div>
                <div class="tab" onclick="_pickerFilter('image',this)">图片</div>
                <div class="tab" onclick="_pickerFilter('video',this)">视频</div>
            </div>
            <div id="picker-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;max-height:55vh;overflow:auto;padding-right:6px">
                ${_renderPickerGrid(assets)}
            </div>
            ${isContentMode ? `
            <div style="margin-top:14px;display:flex;align-items:center;justify-content:space-between">
                <div id="picker-selected-count" style="font-size:12px;color:var(--text-muted)">已选 0 项</div>
                <button type="button" class="btn btn-primary btn-sm" onclick="_pickerConfirmContent()" style="padding:6px 18px;font-size:12px;background:#3b82f6;border:none">确认选择</button>
            </div>` : ''}
        </div>`;
    let dlg = document.getElementById('modal-asset-pick');
    if (!dlg) {
        dlg = document.createElement('div'); dlg.id = 'modal-asset-pick'; dlg.className = 'modal-overlay';
        dlg.onclick = (e) => { if (e.target === dlg) closeM('modal-asset-pick'); };
        document.body.appendChild(dlg);
    }
    dlg.innerHTML = html;
    window._pickerAllAssets = assets;
    openM('modal-asset-pick');
}

function _renderPickerGrid(list) {
    const isContentMode = window._pickerMode === 'content';
    return list.map(a => {
        let url = a.file_path || '';
        if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) {
            url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
        }
        const isVideo = a.file_type === 'video';
        const isAudio = a.file_type === 'audio';
        const selected = window._pickerSelectedIds.includes(a.id);
        const selBorder = selected ? 'border-color:#3b82f6;box-shadow:0 0 0 2px rgba(59,130,246,0.3)' : '';
        const checkMark = selected ? '<div style="position:absolute;top:4px;right:4px;width:22px;height:22px;background:#3b82f6;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:700">✓</div>' : '';
        return `
        <div onclick="_pickerSelect(${a.id})" style="position:relative;border:1px solid var(--border);border-radius:8px;overflow:hidden;cursor:pointer;background:#fff;transition:all .15s;${selBorder}" onmouseover="this.style.borderColor='var(--accent)';this.style.transform='translateY(-2px)'" onmouseout="if(!${selected})this.style.borderColor='var(--border)';this.style.transform='none'">
            <div style="aspect-ratio:1;background:#f5f5f5;display:flex;align-items:center;justify-content:center;overflow:hidden">
                ${isVideo
                    ? `<video src="${url}" muted preload="metadata" style="width:100%;height:100%;object-fit:cover"></video>`
                    : isAudio
                        ? `<div style="font-size:36px">🎵</div>`
                        : `<img src="${url}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">`}
            </div>
            ${checkMark}
            <div style="padding:6px 8px;font-size:11px;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(a.title||a.name)}">${escapeHtml(a.title || a.name)}</div>
        </div>`;
    }).join('');
}

function _pickerFilter(kind, btn) {
    document.querySelectorAll('#modal-asset-pick .tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    let list = window._pickerAllAssets || [];
    if (kind !== 'all') list = list.filter(a => a.file_type === kind);
    document.getElementById('picker-grid').innerHTML = _renderPickerGrid(list);
}

function _pickerSelect(id) {
    const a = (window._pickerAllAssets || []).find(x => x.id === id);
    if (!a) return;
    let url = a.file_path || '';
    if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) {
        url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
    }
    const isContentMode = window._pickerMode === 'content';
    if (isContentMode) {
        // 多选模式：toggle 选中
        const idx = window._pickerSelectedIds.indexOf(id);
        if (idx >= 0) {
            window._pickerSelectedIds.splice(idx, 1);
        } else {
            window._pickerSelectedIds.push(id);
        }
        // 重新渲染网格
        const filter = document.querySelector('#modal-asset-pick .tab.active')?.textContent;
        let kind = 'all';
        if (filter === '图片') kind = 'image';
        else if (filter === '视频') kind = 'video';
        let list = window._pickerAllAssets || [];
        if (kind !== 'all') list = list.filter(x => x.file_type === kind);
        document.getElementById('picker-grid').innerHTML = _renderPickerGrid(list);
        // 更新选中计数
        const cnt = document.getElementById('picker-selected-count');
        if (cnt) cnt.textContent = `已选 ${window._pickerSelectedIds.length} 项`;
    } else {
        // 单选参考模式
        _applyRefAssetToForm({
            id: a.id, url: url,
            type: a.file_type === 'video' ? 'video' : 'image',
            title: a.title || a.name,
            thumb: url,
        });
        closeM('modal-asset-pick');
        toast('✅ 素材已引用', 'ok');
    }
}

// content 模式：确认多选结果
function _pickerConfirmContent() {
    const selIds = window._pickerSelectedIds || [];
    if (!selIds.length) { toast('请至少选择一个素材', 'err'); return; }
    const all = window._pickerAllAssets || [];
    const selectedAssets = selIds.map(id => all.find(x => x.id === id)).filter(Boolean);
    const images = [], videos = [];
    selectedAssets.forEach(a => {
        let url = a.file_path || '';
        if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
        if (a.file_type === 'video') videos.push(url);
        else images.push(url);
    });
    // 写入 hidden 字段
    const imsH = document.getElementById('ai-content-asset-images');
    const vidH = document.getElementById('ai-content-asset-video');
    if (imsH) imsH.value = JSON.stringify(images);
    // 如果有视频则取第一个
    if (vidH) vidH.value = videos[0] || '';
    // 渲染预览
    const prev = document.getElementById('ai-content-assets-preview');
    if (prev) {
        const thumbs = selectedAssets.map(a => {
            let u = a.file_path || '';
            if (u.startsWith('/Users/kevin/WorkBuddy/Claw/')) u = u.replace('/Users/kevin/WorkBuddy/Claw', '');
            const isV = a.file_type === 'video';
            return isV
                ? `<video src="${u}" muted style="width:40px;height:40px;object-fit:cover;border-radius:4px;background:#000"></video>`
                : `<img src="${u}" style="width:40px;height:40px;object-fit:cover;border-radius:4px">`;
        }).join('');
        prev.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                ${thumbs}
                <div style="flex:1;min-width:0">
                    <div style="font-size:12px;font-weight:600;color:#1d4ed8">已选 ${selectedAssets.length} 个素材</div>
                    <div style="font-size:10px;color:var(--text-muted)">${images.length ? images.length + '张图片' : ''}${images.length && videos.length ? ' + ' : ''}${videos.length ? videos.length + '个视频' : ''} · 仅生成文案</div>
                </div>
                <button type="button" class="btn btn-sm btn-outline" onclick="_clearContentAssets()" style="padding:3px 10px;font-size:11px">移除</button>
            </div>`;
    }
    closeM('modal-asset-pick');
    toast('✅ 已选择 ' + selectedAssets.length + ' 个素材', 'ok');
}

function _clearContentAssets() {
    const imsH = document.getElementById('ai-content-asset-images');
    const vidH = document.getElementById('ai-content-asset-video');
    const prev = document.getElementById('ai-content-assets-preview');
    if (imsH) imsH.value = '[]';
    if (vidH) vidH.value = '';
    if (prev) prev.innerHTML = '未选择 · 选择后素材直接作为内容配图/视频，仅 AI 生成文案';
}

// 视频去水印解析
async function doParseLink() {
    const inp = document.getElementById('parse-link-input');
    const url = (inp.value || '').trim();
    const out = document.getElementById('parse-result');
    const btn = document.getElementById('parse-btn');
    if (!url) return toast('请粘贴分享链接', 'err');
    out.innerHTML = '<div class="spinner" style="margin:14px auto"></div>';
    btn.disabled = true; btn.textContent = '解析中…';
    try {
        const r = await $post('/parse-link', { url });
        if (!r.success) {
            out.innerHTML = `<div style="color:var(--danger);background:rgba(239,68,68,0.06);padding:10px;border-radius:6px;font-size:13px">❌ 解析失败：${escapeHtml(r.error||'未知错误')}</div>`;
            return;
        }
        // 暂存原始数据到全局，给保存按钮用
        window._parsedResult = { ...r, raw_input: url };
        const platLabel = { douyin: '抖音', xiaohongshu: '小红书' };
        const isVid = !!r.video_url;
        const imgs = r.images || [];
        out.innerHTML = `
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:14px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <span style="font-size:11px;color:#fff;background:${r.platform==='douyin'?'#fe2c55':'#ff2442'};padding:2px 8px;border-radius:4px;font-weight:600">${platLabel[r.platform]||r.platform}</span>
                    <span style="font-size:13px;color:var(--text-muted)">作者：${escapeHtml(r.author||'未知')}</span>
                </div>
            </div>
            ${r.title ? `<div style="font-size:14px;font-weight:600;margin-bottom:6px">${escapeHtml(r.title)}</div>` : ''}
            ${isVid ? `
                <video src="${r.video_url}" controls autoplay muted loop playsinline style="width:100%;max-height:360px;border-radius:6px;background:#000;margin:6px 0"></video>
            ` : ''}
            ${imgs.length ? `
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px;margin:6px 0">
                    ${imgs.map(u => `<img src="${u}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:4px" onerror="this.style.display='none'">`).join('')}
                </div>
            ` : ''}
            <div style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px">
                <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px">📝 提取的文案（点击复制）</div>
                <div onclick="navigator.clipboard.writeText(this.dataset.copy);toast('已复制文案','ok')" data-copy="${escapeHtml(r.desc||'')}" style="white-space:pre-wrap;font-size:13px;line-height:1.6;background:#f8f8f8;padding:10px;border-radius:6px;cursor:pointer;color:var(--text-secondary);max-height:200px;overflow:auto">${escapeHtml(r.desc||'(无文案)')}</div>
            </div>
            <div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap">
                ${isVid ? `<button class="btn btn-sm btn-primary" onclick="saveParsedToLibrary(false)">💾 保存到素材库</button>` : ''}
                ${isVid ? `<button class="btn btn-sm btn-outline" onclick="removeWatermarkAction()" style="border-color:#ff6b35;color:#ff6b35">🪄 去水印 (MPS)</button>` : ''}
                <button class="btn btn-sm btn-outline" onclick="downloadParsedToLocal()">⬇️ 下载到本地设备</button>
                <button class="btn btn-sm btn-outline" onclick="useParsedAsDraft()">✏️ 用作创作草稿</button>
                ${isVid ? `<button class="btn btn-sm btn-outline" onclick="window.open('${r.video_url}','_blank')">🔗 原始视频</button>` : ''}
            </div>
        </div>`;
    } catch(e) {
        out.innerHTML = `<div style="color:var(--danger);background:rgba(239,68,68,0.06);padding:10px;border-radius:6px;font-size:13px">❌ 解析失败：${escapeHtml(e.message)}</div>`;
    } finally {
        btn.disabled = false; btn.textContent = '🔍 解析';
    }
}

// 保存到素材库（一站式：后端下载视频+建素材记录）
async function saveParsedToLibrary() {
    const r = window._parsedResult;
    if (!r || !r.video_url) return toast('没有可保存的视频', 'err');
    toast('保存中…', 'ok');
    try {
        const j = await $post('/parse-link/save-to-library', {
            video_url: r.video_url,
            title: r.title || '解析视频',
            source: r.platform,
            raw_url: r.raw_url,
            badge: r.platform === 'douyin' ? '抖音' : (r.platform === 'xiaohongshu' ? '小红书' : '解析'),
        });
        if (!j.success) return toast('保存失败：' + (j.error || ''), 'err');
        toast('✅ 已保存到素材库', 'ok');
        if (page === 'media') pgMedia(document.getElementById('app'));
    } catch(e) {
        toast('保存失败：' + e.message, 'err');
    }
}

// MPS 去水印
async function removeWatermarkAction() {
    const r = window._parsedResult;
    if (!r || !r.video_url) return toast('没有视频', 'err');
    if (!confirm('将通过 MPS / 本地 ffmpeg delogo 处理视频右下角和左下角水印区域，并保存到素材库。继续？')) return;
    toast('正在去水印（最多需要 1-3 分钟）…', 'ok');
    try {
        const j = await $post('/parse-link/remove-watermark', {
            video_url: r.video_url,
            source: r.platform,
            title: r.title || '去水印视频',
            save_to_library: true,
        });
        if (!j.success) return toast('去水印失败：' + (j.error || ''), 'err');
        toast(`✅ 去水印完成（${j.method || '-'}），已保存到素材库`, 'ok');
        // 把结果显示在解析框下方
        const out = document.getElementById('parse-result');
        if (out) {
            const tag = document.createElement('div');
            tag.style.cssText = 'margin-top:10px;background:#f0fff0;border:1px solid #b6e0b6;border-radius:6px;padding:10px';
            tag.innerHTML = `<div style="font-size:12px;font-weight:600;color:#2d8c3a;margin-bottom:6px">🪄 去水印完成（${j.method||'-'}）${j.note?` · ${escapeHtml(j.note)}`:''}</div>
                <video src="${j.output_url}" controls style="width:100%;max-height:340px;border-radius:6px;background:#000"></video>`;
            out.appendChild(tag);
        }
        if (page === 'media') pgMedia(document.getElementById('app'));
    } catch(e) {
        toast('去水印失败：' + e.message, 'err');
    }
}

// 下载到本地设备（浏览器触发下载）
async function downloadParsedToLocal() {
    const r = window._parsedResult;
    if (!r || !r.video_url) return toast('没有视频', 'err');
    try {
        toast('准备下载…', 'ok');
        // 通过后端代理下载（避免跨域 + 防盗链）
        const dl = await $post('/parse-link/download', {
            video_url: r.video_url, title: r.title || '', source: r.platform
        });
        if (!dl.success) return toast('下载失败：' + (dl.error||''), 'err');
        // 触发浏览器另存
        const fileResp = await fetch(API + dl.url, { headers: _authHeaders() });
        const blob = await fileResp.blob();
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = u;
        a.download = ((r.title||'video').replace(/[\/\\:*?"<>|]/g,'_').substring(0,40)) + '.mp4';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 1000);
        toast('✅ 已下载到本地设备', 'ok');
    } catch(e) {
        toast('下载失败：' + e.message, 'err');
    }
}

// 用作创作草稿
async function useParsedAsDraft() {
    const r = window._parsedResult;
    if (!r) return;
    try {
        let localVideo = r.video_url;
        if (r.video_url) {
            try {
                const dl = await $post('/parse-link/download', { video_url: r.video_url, title: r.title, source: r.platform });
                if (dl.success && dl.url) localVideo = dl.url;
            } catch(_) {}
        }
        const body = {
            title: (r.title || '解析草稿').slice(0, 60),
            body: r.desc || '',
            content_type: r.video_url ? 'video' : 'image_text',
            platform: r.platform || 'xiaohongshu',
            video_url: localVideo || null,
            images: r.images || [],
            ai_generated: false,
        };
        await $post('/contents', body);
        toast('已保存为草稿，去内容管理编辑', 'ok');
        go('contents');
    } catch(e) { toast(e.message, 'err'); }
}

// === 风格模板 ===
const PLAT_LABEL = { xiaohongshu: '小红书', douyin: '抖音', wechat_channel: '视频号', personal_website: '个人网站' };
const PLAT_COLOR = { xiaohongshu: '#ff2442', douyin: '#fe2c55', wechat_channel: '#07c160', personal_website: '#7c3aed' };
let _tplFilter = 'all';   // all / xiaohongshu / douyin / wechat_channel

async function pgTemplates(el) {
    el.innerHTML = '<div class="spinner"></div>';
    let tpls = [];
    try { tpls = await $get('/templates'); } catch(e) { tpls = []; }
    const filtered = _tplFilter === 'all' ? tpls : tpls.filter(t => t.platform === _tplFilter);
    const groupBy = {};
    for (const t of filtered) {
        groupBy[t.platform] = groupBy[t.platform] || [];
        groupBy[t.platform].push(t);
    }
    el.innerHTML = `
        <div class="page-header">
            <div><h2>风格模板</h2><p class="desc">把好帖子的风格沉淀为模板，AI 创作时一键复用 · 三平台分门别类</p></div>
            <button class="btn btn-primary btn-lg" onclick="openTplEditor()">+ 新建模板</button>
        </div>
        <div class="tabs" style="margin-bottom:18px">
            ${['all','xiaohongshu','douyin','wechat_channel','personal_website'].map(p =>
                `<div class="tab ${_tplFilter===p?'active':''}" onclick="_tplFilter='${p}';pgTemplates(document.getElementById('app'))">${p==='all'?'全部':PLAT_LABEL[p]}</div>`
            ).join('')}
        </div>
        ${filtered.length === 0 ? `
            <div class="empty">
                <h3>暂无模板</h3>
                <p>点击上方"新建模板"或在帖子卡片上点"保存为模板"</p>
            </div>
        ` : `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px">
                ${filtered.map(t => _renderTplCard(t)).join('')}
            </div>
        `}
    `;
}

function _renderTplCard(t) {
    const color = PLAT_COLOR[t.platform] || '#999';
    return `
    <div style="border:1px solid var(--border);border-radius:10px;background:#fff;padding:14px;display:flex;flex-direction:column;gap:8px;position:relative">
        <div style="display:flex;align-items:center;justify-content:space-between">
            <span style="font-size:11px;color:#fff;background:${color};padding:2px 8px;border-radius:4px;font-weight:600">${PLAT_LABEL[t.platform]||t.platform}</span>
            ${t.is_builtin ? '<span style="font-size:10px;color:var(--text-muted)">🔒 内置</span>' : ''}
        </div>
        <div style="font-size:15px;font-weight:600;color:var(--text-primary)">${t.cover_emoji||'📌'} ${escapeHtml(t.name)}</div>
        <div style="font-size:11px;color:var(--text-muted);min-height:30px">${escapeHtml(t.description || t.category || '')}</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px">
            <span style="font-size:10px;color:var(--text-muted);padding:2px 6px;background:#f5f5f5;border-radius:3px">风格 · ${t.style}</span>
            <span style="font-size:10px;color:var(--text-muted);padding:2px 6px;background:#f5f5f5;border-radius:3px">配图 · ${t.image_style} ×${t.image_count}</span>
            ${t.video_duration ? `<span style="font-size:10px;color:var(--text-muted);padding:2px 6px;background:#f5f5f5;border-radius:3px">视频 · ${t.video_duration}s</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;margin-top:6px">
            <button class="btn btn-primary btn-sm" style="flex:1" onclick='useTplCreate(${t.id})'>用此模板</button>
            <button class="btn btn-outline btn-sm" onclick='openTplEditor(${t.id})'>编辑</button>
            ${t.is_builtin ? '' : `<button class="btn btn-outline btn-sm" onclick='delTpl(${t.id})' style="color:#d32f2f">删</button>`}
        </div>
    </div>`;
}

function escapeHtml(s) {
    return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function delTpl(id) {
    if (!isAdmin()) { toast('删除模板需管理员权限', 'err'); return; }
    if (!confirm('确定删除？')) return;
    try { await $del(`/templates/${id}`);
        toast('已删除', 'ok'); pgTemplates(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

async function useTplCreate(id) {
    // 用模板，跳转到 AI 创作并预填
    try {
        const tpl = await $get('/templates/' + id);
        sessionStorage.setItem('use_template', JSON.stringify(tpl));
        // 计数 +1
        fetch(API + '/templates/' + id + '/use', { method: 'POST', headers: _authHeaders() }).catch(()=>{});
        toast(`已选中模板《${tpl.name}》，去创作页填主题`, 'ok');
        go('create');
    } catch(e) { toast(e.message, 'err'); }
}

async function openTplEditor(id) {
    let tpl = {
        name: '', platform: 'xiaohongshu', category: '', description: '',
        style: 'casual', tone_prompt: '', title_pattern: '', sample_title: '', sample_body: '',
        image_style: 'minimal', image_count: 3, image_prompt_suffix: '',
        cover_emoji: '🌸', suggested_tags: [],
        video_style: '', video_duration: null, video_aspect: '9:16', video_prompt_suffix: '',
    };
    if (id) {
        try { tpl = await $get('/templates/' + id); } catch(e) { return toast(e.message, 'err'); }
    }
    const isEdit = !!id;
    const isBuiltin = tpl.is_builtin;
    const html = `
    <div class="modal" style="max-width:680px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">
            <h3 style="margin:0;font-size:18px">${isEdit?'编辑模板':'+ 新建风格模板'}</h3>
            <button onclick="closeM('modal-tpl')" style="background:none;border:none;font-size:22px;cursor:pointer;color:#999">×</button>
        </div>
        <div style="max-height:65vh;overflow:auto;padding-right:6px">
            <div class="form-group">
                <label>模板名称</label>
                <input id="tpl-name" value="${escapeHtml(tpl.name)}" placeholder="如：极简卡片治愈风" ${isBuiltin?'disabled':''}>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>适配平台</label>
                    <select id="tpl-platform" ${isBuiltin?'disabled':''}>
                        <option value="xiaohongshu" ${tpl.platform==='xiaohongshu'?'selected':''}>小红书</option>
                        <option value="douyin" ${tpl.platform==='douyin'?'selected':''}>抖音</option>
                        <option value="wechat_channel" ${tpl.platform==='wechat_channel'?'selected':''}>视频号</option>
                        <option value="personal_website" ${tpl.platform==='personal_website'?'selected':''}>个人网站</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>分类</label>
                    <input id="tpl-category" value="${escapeHtml(tpl.category||'')}" placeholder="情绪共鸣 / 干货种草 / vlog ...">
                </div>
            </div>
            <div class="form-group">
                <label>简介</label>
                <input id="tpl-desc" value="${escapeHtml(tpl.description||'')}" placeholder="一句话描述适用场景">
            </div>
            <hr style="margin:14px 0;border:0;border-top:1px solid var(--border)">
            <div style="font-size:13px;font-weight:600;color:var(--text-primary);margin-bottom:8px">📝 文案风格</div>
            <div class="form-row">
                <div class="form-group">
                    <label>风格</label>
                    <select id="tpl-style">
                        <option value="casual" ${tpl.style==='casual'?'selected':''}>口语随性</option>
                        <option value="emotional" ${tpl.style==='emotional'?'selected':''}>情绪共鸣</option>
                        <option value="professional" ${tpl.style==='professional'?'selected':''}>专业干货</option>
                        <option value="humorous" ${tpl.style==='humorous'?'selected':''}>幽默搞笑</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>封面 emoji</label>
                    <input id="tpl-emoji" value="${escapeHtml(tpl.cover_emoji||'')}" maxlength="2">
                </div>
            </div>
            <div class="form-group">
                <label>语气描述（注入到 AI 写作 system prompt）</label>
                <textarea id="tpl-tone" rows="3" placeholder="例：用真人日记口吻，长短句交错...">${escapeHtml(tpl.tone_prompt||'')}</textarea>
            </div>
            <div class="form-group">
                <label>标题套路</label>
                <input id="tpl-title-pattern" value="${escapeHtml(tpl.title_pattern||'')}" placeholder="例：xx真的救了我 / xx必看">
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>示范标题</label>
                    <input id="tpl-sample-title" value="${escapeHtml(tpl.sample_title||'')}">
                </div>
                <div class="form-group">
                    <label>建议 tags（逗号分隔）</label>
                    <input id="tpl-tags" value="${(tpl.suggested_tags||[]).join(',')}">
                </div>
            </div>
            <div class="form-group">
                <label>示范正文</label>
                <textarea id="tpl-sample-body" rows="3">${escapeHtml(tpl.sample_body||'')}</textarea>
            </div>
            <hr style="margin:14px 0;border:0;border-top:1px solid var(--border)">
            <div style="font-size:13px;font-weight:600;color:var(--text-primary);margin-bottom:8px">🖼️ 配图偏好</div>
            <div class="form-row">
                <div class="form-group">
                    <label>配图风格</label>
                    <select id="tpl-img-style">
                        <option value="minimal" ${tpl.image_style==='minimal'?'selected':''}>极简</option>
                        <option value="illustration" ${tpl.image_style==='illustration'?'selected':''}>插画</option>
                        <option value="photo" ${tpl.image_style==='photo'?'selected':''}>真实摄影</option>
                        <option value="card" ${tpl.image_style==='card'?'selected':''}>卡片大字</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>配图数量</label>
                    <input id="tpl-img-count" type="number" min="0" max="9" value="${tpl.image_count||3}">
                </div>
            </div>
            <div class="form-group">
                <label>图片 prompt 后缀（生图时附加关键词）</label>
                <input id="tpl-img-suffix" value="${escapeHtml(tpl.image_prompt_suffix||'')}" placeholder="例：浅色背景, 大字, 可爱卡通女生">
            </div>
            <hr style="margin:14px 0;border:0;border-top:1px solid var(--border)">
            <div style="font-size:13px;font-weight:600;color:var(--text-primary);margin-bottom:8px">🎬 视频偏好（仅视频帖用）</div>
            <div class="form-row">
                <div class="form-group">
                    <label>视频时长（秒）</label>
                    <input id="tpl-vid-duration" type="number" min="0" value="${tpl.video_duration||''}">
                </div>
                <div class="form-group">
                    <label>画幅</label>
                    <select id="tpl-vid-aspect">
                        <option value="">不限</option>
                        <option value="9:16" ${tpl.video_aspect==='9:16'?'selected':''}>9:16 竖屏</option>
                        <option value="16:9" ${tpl.video_aspect==='16:9'?'selected':''}>16:9 横屏</option>
                        <option value="1:1" ${tpl.video_aspect==='1:1'?'selected':''}>1:1 方形</option>
                    </select>
                </div>
            </div>
            <div class="form-group">
                <label>视频 prompt 后缀</label>
                <input id="tpl-vid-suffix" value="${escapeHtml(tpl.video_prompt_suffix||'')}" placeholder="例：vlog 风格, 节奏快, 9:16 竖屏">
            </div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px">
            <button class="btn btn-outline" onclick="closeM('modal-tpl')">取消</button>
            <button class="btn btn-primary" onclick='saveTpl(${id||'null'})'>${isEdit?'保存':'创建'}</button>
        </div>
    </div>`;
    let dlg = document.getElementById('modal-tpl');
    if (!dlg) {
        dlg = document.createElement('div');
        dlg.id = 'modal-tpl';
        dlg.className = 'modal-overlay';
        dlg.onclick = (e) => { if (e.target === dlg) closeM('modal-tpl'); };
        document.body.appendChild(dlg);
    }
    dlg.innerHTML = html;
    openM('modal-tpl');
}

async function saveTpl(id) {
    const data = {
        name: document.getElementById('tpl-name').value.trim(),
        platform: document.getElementById('tpl-platform').value,
        category: document.getElementById('tpl-category').value.trim(),
        description: document.getElementById('tpl-desc').value.trim(),
        style: document.getElementById('tpl-style').value,
        cover_emoji: document.getElementById('tpl-emoji').value.trim(),
        tone_prompt: document.getElementById('tpl-tone').value.trim(),
        title_pattern: document.getElementById('tpl-title-pattern').value.trim(),
        sample_title: document.getElementById('tpl-sample-title').value.trim(),
        sample_body: document.getElementById('tpl-sample-body').value.trim(),
        suggested_tags: document.getElementById('tpl-tags').value.split(',').map(s=>s.trim()).filter(Boolean),
        image_style: document.getElementById('tpl-img-style').value,
        image_count: parseInt(document.getElementById('tpl-img-count').value) || 0,
        image_prompt_suffix: document.getElementById('tpl-img-suffix').value.trim(),
        video_duration: parseInt(document.getElementById('tpl-vid-duration').value) || null,
        video_aspect: document.getElementById('tpl-vid-aspect').value || null,
        video_prompt_suffix: document.getElementById('tpl-vid-suffix').value.trim(),
    };
    if (!data.name) return toast('请填写模板名称', 'err');
    try {
        if (id) { await $put('/templates/' + id, data); }
        else    { await $post('/templates', data); }
        toast(id?'已更新':'已创建', 'ok'); closeM('modal-tpl');
        pgTemplates(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

// 把已有内容一键存为模板
async function saveAsTemplate(contentId) {
    const name = prompt('给这个风格起个名字（如：极简卡片治愈风）');
    if (!name) return;
    const desc = prompt('简介（可选，描述适用场景）') || '';
    try {
        const r = await $post('/templates/from-content', { content_id: contentId, name, description: desc });
        toast(`已保存为模板《${r.name}》`, 'ok');
    } catch(e) { toast(e.message, 'err'); }
}

// 聊天框：选风格模板
async function openChatTplPicker() {
    let tpls = [];
    try { tpls = await $get('/templates'); } catch(e) { return toast('加载失败：'+e.message, 'err'); }
    if (!tpls.length) return toast('暂无模板，请去『风格模板』页新建', 'err');
    const groups = {};
    for (const t of tpls) {
        groups[t.platform] = groups[t.platform] || [];
        groups[t.platform].push(t);
    }
    const html = `
    <div class="modal" style="max-width:540px;padding:24px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">
            <h3 style="margin:0;font-size:18px">🎨 选择风格模板</h3>
            <button onclick="closeM('modal-tpl-pick')" style="background:none;border:none;font-size:22px;cursor:pointer;color:#999">×</button>
        </div>
        <div style="max-height:60vh;overflow:auto">
            ${Object.keys(groups).map(p => `
                <div style="margin-bottom:14px">
                    <div style="font-size:12px;font-weight:700;color:${PLAT_COLOR[p]||'#999'};margin-bottom:6px">${PLAT_LABEL[p]||p}</div>
                    ${groups[p].map(t => `
                        <div onclick="pickChatTpl(${t.id},'${escapeHtml(t.name).replace(/'/g,"\\'")}','${t.platform}')" style="padding:10px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;cursor:pointer;display:flex;align-items:center;gap:10px;transition:all .15s" onmouseover="this.style.borderColor='var(--accent)';this.style.background='rgba(255,107,53,0.04)'" onmouseout="this.style.borderColor='var(--border)';this.style.background='transparent'">
                            <span style="font-size:20px">${t.cover_emoji||'📌'}</span>
                            <div style="flex:1">
                                <div style="font-size:13px;font-weight:600;color:var(--text-primary)">${escapeHtml(t.name)}${t.is_builtin?' <span style=\"font-size:10px;color:#999\">内置</span>':''}</div>
                                <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${escapeHtml(t.description||t.category||'')}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `).join('')}
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
            <button class="btn btn-outline" onclick="window._chatTemplateId=null;closeM('modal-tpl-pick');toast('已取消模板选择','ok')">不用模板</button>
            <button class="btn btn-primary" onclick="closeM('modal-tpl-pick')">关闭</button>
        </div>
    </div>`;
    let dlg = document.getElementById('modal-tpl-pick');
    if (!dlg) {
        dlg = document.createElement('div');
        dlg.id = 'modal-tpl-pick';
        dlg.className = 'modal-overlay';
        dlg.onclick = (e) => { if (e.target === dlg) closeM('modal-tpl-pick'); };
        document.body.appendChild(dlg);
    }
    dlg.innerHTML = html;
    openM('modal-tpl-pick');
}

function pickChatTpl(id, name, platform) {
    window._chatTemplateId = id;
    closeM('modal-tpl-pick');
    const body = document.getElementById('chat-body');
    if (body) {
        const banner = document.createElement('div');
        banner.style.cssText = 'background:rgba(255,107,53,0.08);border:1px dashed var(--accent);border-radius:6px;padding:8px;margin:6px 0;font-size:12px;color:var(--accent);display:flex;justify-content:space-between;align-items:center';
        banner.innerHTML = `<span>🎨 已选中模板：${escapeHtml(name)}（${PLAT_LABEL[platform]||platform}）</span><button onclick="window._chatTemplateId=null;this.parentElement.remove()" style="background:none;border:none;cursor:pointer;color:#999">取消</button>`;
        body.appendChild(banner);
        body.scrollTop = body.scrollHeight;
    }
    toast(`已选模板《${name}》，下条创作就用这个风格`, 'ok');
}

// === 后台管理 ===
async function pgAdmin(el) {
    el.innerHTML = '<div class="spinner"></div>';
    let settings = {}, users = [], stats = {};
    try { settings = await $get('/admin/settings'); } catch(e) {}
    try { users = await $get('/admin/users'); } catch(e) {}
    try { stats = await $get('/admin/user-stats'); } catch(e) {}

    el.innerHTML = `
        <div class="page-header">
            <div><h2>后台管理</h2><p class="desc">系统配置 · 用户管理 · 使用统计</p></div>
        </div>

        <div class="stats-row" style="grid-template-columns:repeat(5,1fr)">
            <div class="stat-box c1"><div class="num">${stats.total_users||0}</div><div class="label">注册用户</div></div>
            <div class="stat-box c2"><div class="num">${stats.total_contents||0}</div><div class="label">内容总数</div></div>
            <div class="stat-box c3"><div class="num">${stats.total_publishes||0}</div><div class="label">发布次数</div></div>
            <div class="stat-box c4"><div class="num">${stats.total_accounts||0}</div><div class="label">平台账号</div></div>
            <div class="stat-box c1"><div class="num">${stats.recent_contents_7d||0}</div><div class="label">近7天新增</div></div>
        </div>

        <div class="grid-2">
            <!-- 系统设置 -->
            <div class="card" ${isAdmin()?'':'style="opacity:0.7"'}>
                <div class="card-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                    系统设置 ${isAdmin()?'':'<span style="font-size:11px;color:var(--text-muted);margin-left:8px">（仅管理员可修改）</span>'}
                </div>
                <form onsubmit="saveSettings(event)">
                    <div class="form-group">
                        <label>系统名称</label>
                        <input type="text" name="system_name" value="${settings.system_name||'HOT AI 热爱'}" required>
                    </div>
                    <div class="form-group">
                        <label>副标题</label>
                        <input type="text" name="tagline" value="${settings.tagline||''}">
                    </div>
                    <div class="form-group">
                        <label>主题色</label>
                        <div style="display:flex;gap:10px;align-items:center">
                            <input type="color" name="primary_color" value="${settings.primary_color||'#ff6b35'}" style="width:60px;padding:4px;height:40px">
                            <input type="text" name="primary_color_text" value="${settings.primary_color||'#ff6b35'}" style="flex:1">
                        </div>
                    </div>
                    <div class="form-group">
                        <label>自定义 Logo</label>
                        <div style="display:flex;gap:10px;align-items:center">
                            ${settings.logo_url ? `<img src="${settings.logo_url}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;border:1px solid var(--border)">` : '<div style="width:48px;height:48px;border-radius:10px;background:var(--bg-input);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:20px">🔥</div>'}
                            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('logo-upload').click()">上传Logo</button>
                            <input type="file" id="logo-upload" style="display:none" accept="image/*" onchange="uploadLogo(event)">
                        </div>
                    </div>
                    <button type="submit" class="btn btn-primary" style="width:100%" ${isAdmin()?'':'disabled'}>保存设置</button>
                </form>
            </div>

            <!-- 平台统计 -->
            <div class="card">
                <div class="card-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                    内容分布
                </div>
                <div style="margin-bottom:18px">
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">按平台</div>
                    ${(stats.platform_stats||[]).map(p => `
                        <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px">
                            <span class="ptag ptag-${pTag(p.platform)}">${pName(p.platform)}</span>
                            <strong>${p.count}</strong>
                        </div>
                    `).join('') || '<div style="color:var(--text-muted);font-size:12px">暂无数据</div>'}
                </div>
                <div>
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">按状态</div>
                    ${(stats.status_stats||[]).map(s => `
                        <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px">
                            <span class="badge ${statusCls(s.status)}">${statusTxt(s.status)}</span>
                            <strong>${s.count}</strong>
                        </div>
                    `).join('') || '<div style="color:var(--text-muted);font-size:12px">暂无数据</div>'}
                </div>
            </div>
        </div>

        <!-- 用户列表 -->
        <div class="card" style="margin-top:24px">
            <div class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>
                用户列表 · 共 ${users.length} 位
            </div>
            <div class="table-wrap">
                <table>
                    <thead><tr><th>ID</th><th>用户名</th><th>角色</th><th>状态</th><th>注册时间</th><th>最后登录</th><th>操作</th></tr></thead>
                    <tbody>
                        ${users.length ? users.map(u => {
                            const roleLabel = u.role === 'admin' ? '👑 管理员' :
                                              u.role === 'operator' ? '⚙️ 运营' :
                                              '普通用户';
                            const statusBadge = u.needs_approval
                                ? '<span class="badge badge-warning">⏳ 待审批</span>'
                                : (u.is_active
                                    ? '<span class="badge badge-success">已激活</span>'
                                    : '<span class="badge badge-gray">已停用</span>');
                            let actions = '';
                            if (u.needs_approval) {
                                actions = `<button class="btn btn-sm btn-primary" style="margin-right:6px" onclick="approveUser(${u.id}, '${(u.username||'').replace(/'/g,"\\'")}')"  >✅ 审批通过</button>
                                   <button class="btn btn-sm btn-outline" onclick="rejectUser(${u.id}, '${(u.username||'').replace(/'/g,"\\'")}')">❌ 拒绝</button>`;
                            } else if (u.username === 'admin') {
                                actions = '<span style="color:var(--text-muted);font-size:11px">内置账号</span>';
                            } else if (isAdmin()) {
                                actions = `<select onchange="setUserRole(${u.id}, this.value, '${(u.username||'').replace(/'/g,"\\'")}')" style="padding:3px 6px;font-size:11px;border:1px solid var(--border);border-radius:4px;background:var(--bg-input);color:var(--text-primary);margin-right:6px">
                                    <option value="user" ${u.role==='user'?'selected':''}>普通用户</option>
                                    <option value="operator" ${u.role==='operator'?'selected':''}>运营</option>
                                    <option value="admin" ${u.role==='admin'?'selected':''}>管理员</option>
                                </select>
                                <button class="btn btn-sm btn-outline" style="margin-right:6px" onclick="adminResetPwd(${u.id}, '${(u.username||'').replace(/'/g,"\\'")}')">改密码</button>
                                <button class="btn btn-sm btn-outline" onclick="toggleUserActive(${u.id}, ${!u.is_active}, '${(u.username||'').replace(/'/g,"\\'")}')">${u.is_active?'停用':'启用'}</button>`;
                            } else {
                                actions = `<span style="color:var(--text-muted);font-size:11px">${roleLabel}</span>`;
                            }
                            // 最后登录时间：显示具体时间
                            const formatLastLogin = (ts) => {
                                if (!ts) return '<span style="color:var(--text-muted)">从未登录</span>';
                                const d = new Date(ts);
                                return d.toLocaleString('zh-CN', {year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
                            };
                            return `
                            <tr>
                                <td>${u.id}</td>
                                <td style="font-weight:600">${u.username}${u.email?`<div style="font-weight:400;color:var(--text-muted);font-size:11px">${u.email}</div>`:''}</td>
                                <td>${roleLabel}</td>
                                <td>${statusBadge}</td>
                                <td style="color:var(--text-muted);font-size:12px">${u.created_at?new Date(u.created_at).toLocaleString('zh-CN'):'-'}</td>
                                <td style="font-size:12px" title="${u.last_login_at?new Date(u.last_login_at).toLocaleString('zh-CN'):'从未登录'}">${formatLastLogin(u.last_login_at)}</td>
                                <td>${actions}</td>
                            </tr>`;
                        }).join('') : '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--text-muted)">暂无注册用户</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

async function approveUser(id, username) {
    if (!confirm(`审批通过用户「${username}」？通过后该用户即可登录使用。`)) return;
    try {
        await $post(`/admin/users/${id}/approve`, {});
        toast(`✅ 已审批通过「${username}」`, 'ok');
        pgAdmin(document.getElementById('app'));
    } catch(e) { toast('审批失败：' + e.message, 'err'); }
}

async function rejectUser(id, username) {
    if (!confirm(`拒绝用户「${username}」的注册申请？此操作会删除该用户账号，不可恢复。`)) return;
    try {
        await $post(`/admin/users/${id}/reject`, {});
        toast(`已拒绝并删除「${username}」`, 'ok');
        pgAdmin(document.getElementById('app'));
    } catch(e) { toast('操作失败：' + e.message, 'err'); }
}

async function toggleUserActive(id, active, username) {
    if (!confirm(`确定${active?'启用':'停用'}用户「${username}」？`)) return;
    try {
        const r = await fetch('/auth/users/' + id + '/active', {
            method: 'PUT',
            headers: _authHeaders({'Content-Type':'application/json'}),
            body: JSON.stringify({is_active: active})
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.detail || '操作失败');
        toast(d.message || '操作成功', 'ok');
        pgAdmin(document.getElementById('app'));
    } catch(e) { toast('失败：' + e.message, 'err'); }
}

async function setUserRole(id, newRole, username) {
    if (!confirm(`确定将用户「${username}」角色改为 ${newRole==='admin'?'管理员':newRole==='operator'?'运营':'普通用户'}？`)) {
        pgAdmin(document.getElementById('app'));  // 恢复 select 状态
        return;
    }
    try {
        const r = await fetch('/auth/users/' + id + '/role', {
            method: 'PUT',
            headers: _authHeaders({'Content-Type':'application/json'}),
            body: JSON.stringify({role: newRole})
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.detail || '操作失败');
        toast(d.message || '角色已更新', 'ok');
        pgAdmin(document.getElementById('app'));
    } catch(e) { toast('失败：' + e.message, 'err'); pgAdmin(document.getElementById('app')); }
}

async function adminResetPwd(id, username) {
    const newPwd = prompt(`请输入「${username}」的新密码（至少4位）：`);
    if (!newPwd || newPwd.length < 4) { if(newPwd!==null) alert('密码至少4位'); return; }
    try {
        const r = await fetch('/auth/users/' + id + '/password', {
            method: 'PUT',
            headers: _authHeaders({'Content-Type':'application/json'}),
            body: JSON.stringify({new_password: newPwd})
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.detail || '操作失败');
        toast(d.message || '密码已重置', 'ok');
    } catch(e) { toast('失败：' + e.message, 'err'); }
}

async function saveSettings(e) {
    e.preventDefault();
    const f = e.target;
    const data = {
        system_name: f.system_name.value,
        tagline: f.tagline.value,
        primary_color: f.primary_color.value,
    };
    try {
        await $post('/admin/settings', data);
        toast('设置已保存', 'ok');
        applyBranding();  // 立即应用
    } catch(err) { toast('保存失败: ' + err.message, 'err'); }
}

async function uploadLogo(e) {
    const f = e.target.files[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    try {
        const r = await fetch(API + '/admin/logo', { method: 'POST', headers: _authHeaders(), body: fd });
        const d = await r.json();
        toast('Logo已更新', 'ok');
        applyBranding();  // 立即更新侧栏logo
        pgAdmin(document.getElementById('app'));
    } catch(err) { toast('上传失败', 'err'); }
}

// 应用品牌设置到侧栏
async function applyBranding() {
    try {
        const cfg = await $get('/admin/settings');
        const brand = document.querySelector('.brand');
        if (!brand) return;
        
        // 更新文字
        const h1 = brand.querySelector('.brand-info h1');
        const p = brand.querySelector('.brand-info p');
        if (h1 && cfg.system_name) h1.textContent = cfg.system_name;
        if (p && cfg.tagline) p.textContent = cfg.tagline;
        
        // 更新logo
        const logoBox = brand.querySelector('.brand-logo');
        if (logoBox) {
            if (cfg.logo_url) {
                logoBox.innerHTML = `<img src="${cfg.logo_url}?t=${Date.now()}" style="width:100%;height:100%;object-fit:cover;border-radius:14px;position:relative;z-index:2" alt="logo">`;
            }
            // 没有自定义logo则保留默认火焰SVG（不修改）
        }
        
        // 更新主题色
        if (cfg.primary_color) {
            document.documentElement.style.setProperty('--fire-1', cfg.primary_color);
            document.documentElement.style.setProperty('--accent', cfg.primary_color);
        }
        
        // 更新 title
        if (cfg.system_name) {
            document.title = `${cfg.system_name} - ${cfg.tagline || '社媒AI营销平台'}`;
        }
    } catch(e) {
        // 静默失败
    }
}

// === 发帖日志 ===
let _logPage = 1, _actPage = 1, _logPerPage = 10, _actPerPage = 10;

async function pgLogs(el, logPage, actPage) {
    logPage = logPage || _logPage || 1;
    actPage = actPage || _actPage || 1;
    _logPage = logPage;
    _actPage = actPage;
    el.innerHTML = '<div class="spinner"></div>';

    const logOff = (logPage - 1) * _logPerPage;
    const actOff = (actPage - 1) * _actPerPage;
    let data = {total: 0, records: []}, actData = {total: 0, records: []};
    try { data = await $get(`/admin/publish-logs?limit=${_logPerPage}&offset=${logOff}`); } catch(e) {}
    try { actData = await $get(`/admin/activity-log?limit=${_actPerPage}&offset=${actOff}`); } catch(e) {}
    const logs = data.records || [];
    const total = data.total || 0;
    const activities = actData.records || [];
    const actTotal = actData.total || 0;
    const stats = data.stats || { total, completed: 0, failed: 0, running: 0 };

    const succ = stats.completed || 0;
    const failed = stats.failed || 0;
    const running = stats.running || 0;
    const logPages = Math.ceil(total / _logPerPage) || 1;
    const actPages = Math.ceil(actTotal / _actPerPage) || 1;

    el.innerHTML = `
        <div class="page-header">
            <div><h2>发帖日志</h2><p class="desc">完整的发布操作记录 · 运营活动流水</p></div>
            <button class="btn btn-outline" onclick="pgLogs(document.getElementById('app'))">刷新</button>
        </div>

        <div class="stats-row">
            <div class="stat-box c1"><div class="num">${total}</div><div class="label">总发帖次数</div></div>
            <div class="stat-box c2"><div class="num">${succ}</div><div class="label">发布成功</div></div>
            <div class="stat-box c3"><div class="num">${running}</div><div class="label">进行中</div></div>
            <div class="stat-box c4" style="--border:rgba(239,68,68,0.2)"><div class="num" style="color:var(--danger)">${failed}</div><div class="label">失败次数</div></div>
        </div>

        <div class="tabs">
            <div class="tab active" onclick="filterLogs('all',this)">全部</div>
            <div class="tab" onclick="filterLogs('completed',this)">成功</div>
            <div class="tab" onclick="filterLogs('failed',this)">失败</div>
            <div class="tab" onclick="filterLogs('running',this)">进行中</div>
        </div>

        <div class="grid-2" style="grid-template-columns:3fr 1fr;gap:24px">
            <!-- 发帖日志表 -->
            <div class="card" style="padding:0;overflow:hidden">
                <div style="padding:18px 24px 0;font-size:15px;font-weight:700">发布记录</div>
                <div class="table-wrap" style="margin-top:14px">
                    <table id="logs-table" style="width:100%;table-layout:fixed">
                        ${renderLogsTable(logs)}
                    </table>
                </div>
                <div style="padding:12px 24px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border)">
                    <span style="font-size:12px;color:var(--text-muted)">共 ${total} 条</span>
                    <div style="display:flex;gap:6px;align-items:center">
                        <button class="btn btn-sm btn-outline" ${logPage<=1?'disabled style="opacity:0.4"':''} onclick="pgLogs(document.getElementById('app'),${logPage-1},${actPage})">上一页</button>
                        <span style="font-size:12px;color:var(--text-secondary)">${logPage} / ${logPages}</span>
                        <button class="btn btn-sm btn-outline" ${logPage>=logPages?'disabled style="opacity:0.4"':''} onclick="pgLogs(document.getElementById('app'),${logPage+1},${actPage})">下一页</button>
                    </div>
                </div>
            </div>

            <!-- 活动时间线 -->
            <div class="card">
                <div class="card-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    活动时间线
                </div>
                <div style="max-height:600px;overflow-y:auto;padding-right:8px">
                    ${activities.length ? activities.map(a => `
                        <div style="display:flex;gap:10px;padding:12px 0;border-bottom:1px solid var(--border)">
                            <div style="font-size:18px;flex-shrink:0">${a.icon||'•'}</div>
                            <div style="flex:1;min-width:0">
                                <div style="font-size:13px;font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.title||''}${a.user_name ? ` <span style="font-size:11px;color:var(--fire-1);font-weight:400">by ${escapeHtml(a.user_name)}</span>` : ''}</div>
                                <div style="font-size:11px;color:var(--text-muted);margin-top:3px">${a.detail||''}</div>
                                <div style="font-size:10px;color:var(--text-muted);margin-top:3px">${a.time?new Date(a.time).toLocaleString('zh-CN'):''}</div>
                            </div>
                        </div>
                    `).join('') : '<div class="empty" style="padding:30px"><p>暂无活动</p></div>'}
                </div>
                <div style="padding:10px 0 0;display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);margin-top:8px">
                    <span style="font-size:12px;color:var(--text-muted)">共 ${actTotal} 条</span>
                    <div style="display:flex;gap:6px;align-items:center">
                        <button class="btn btn-sm btn-outline" ${actPage<=1?'disabled style="opacity:0.4"':''} onclick="pgLogs(document.getElementById('app'),${logPage},${actPage-1})">上一页</button>
                        <span style="font-size:12px;color:var(--text-secondary)">${actPage} / ${actPages}</span>
                        <button class="btn btn-sm btn-outline" ${actPage>=actPages?'disabled style="opacity:0.4"':''} onclick="pgLogs(document.getElementById('app'),${logPage},${actPage+1})">下一页</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- 本地代理队列 -->
        <div class="card" style="margin-top:20px" id="agent-queue-card">
            <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <div style="display:flex;align-items:center;gap:8px">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                    本地代理队列（抖音/小红书本地发布）
                    <span id="agent-online-badge"></span>
                </div>
                <div style="display:flex;gap:6px">
                    <button class="btn btn-sm btn-outline" onclick="showAgentGuide()">📖 使用指南</button>
                    <button class="btn btn-sm btn-outline" onclick="refreshAgentQueue()">刷新</button>
                </div>
            </div>
            <p style="font-size:12px;color:var(--text-muted);margin:4px 0 12px">抖音/小红书通过本地电脑网络发布，发布流量走本地公网出口。对内容点「🏠 本地发布」入队后，本地发布 Agent 会自动领取并完成发布</p>
            <div id="agent-queue-list" style="min-height:40px">
                <div class="spinner-sm" style="margin:10px auto"></div>
            </div>
        </div>
    `;
    window._allLogs = logs;
    // 异步加载 agent 队列
    refreshAgentQueue();
}

function renderLogsTable(logs) {
    return `
        <thead><tr><th style="width:80px;white-space:nowrap">时间</th><th style="width:22%;min-width:160px">内容</th><th style="width:70px;white-space:nowrap">平台</th><th style="width:90px;white-space:nowrap">账号</th><th style="width:80px;white-space:nowrap">发布用户</th><th style="width:80px;white-space:nowrap">状态</th><th style="width:60px;white-space:nowrap">耗时</th><th style="width:110px;white-space:nowrap">模型</th><th>详情 / 错误信息</th></tr></thead>
        <tbody>
            ${logs.length ? logs.map(l => {
                const errHtml = l.error_message
                    ? `<div style="color:var(--danger);font-size:11px;line-height:1.4;max-width:320px;word-break:break-all;cursor:pointer;max-height:54px;overflow:hidden;position:relative" onclick="this.style.maxHeight=this.style.maxHeight==='54px'?'none':'54px'">${escapeHtml(l.error_message)}<div style="position:absolute;bottom:0;left:0;right:0;height:18px;background:linear-gradient(transparent,var(--bg-primary));pointer-events:none"></div></div>`
                    : '';
                const modelHtml = l.models
                    ? `<span style="font-size:11px;color:var(--fire-1);white-space:nowrap">${escapeHtml(l.models)}</span>`
                    : '<span style="font-size:11px;color:var(--text-muted)">-</span>';
                return `
                <tr>
                    <td style="font-size:11px;color:var(--text-muted)">${l.created_at?new Date(l.created_at).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'-'}</td>
                    <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(l.content_title||'')}">${escapeHtml(l.content_title||'')}</td>
                    <td><span class="ptag ptag-${pTag(l.platform)}">${pName(l.platform)}</span></td>
                    <td style="font-size:12px">${escapeHtml(l.account_name||'')}</td>
                    <td style="font-size:12px;color:var(--text-secondary)">${escapeHtml(l.user_name||'-')}</td>
                    <td>${getLogStatusBadge(l.status)}</td>
                    <td style="font-size:11px;color:var(--text-muted)">${l.duration_seconds?l.duration_seconds.toFixed(1)+'s':'-'}</td>
                    <td>${modelHtml}</td>
                    <td>
                        ${l.platform_url?`<a href="${l.platform_url}" target="_blank" class="btn btn-sm btn-outline">查看帖子</a>`:''}
                        ${errHtml}
                        ${!l.platform_url && !l.error_message ? '-' : ''}
                    </td>
                </tr>`;
            }).join('') : '<tr><td colspan="9" style="text-align:center;padding:50px;color:var(--text-muted)">暂无发帖记录<br><span style="font-size:12px;margin-top:8px;display:inline-block">去发一条看看吧</span></td></tr>'}
        </tbody>
    `;
}

function getLogStatusBadge(s) {
    const m = {completed:'<span class="badge badge-success">✓ 成功</span>',failed:'<span class="badge badge-danger">✗ 失败</span>',running:'<span class="badge badge-warning">⏳ 进行中</span>',pending:'<span class="badge badge-gray">待处理</span>'};
    return m[s] || `<span class="badge badge-gray">${s}</span>`;
}

function filterLogs(status, tab) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const filtered = status === 'all' ? window._allLogs : (window._allLogs||[]).filter(l => l.status === status);
    document.getElementById('logs-table').innerHTML = renderLogsTable(filtered);
}

// === 本地代理队列 ===
let _agentQueueTimer = null;
async function refreshAgentQueue() {
    const el = document.getElementById('agent-queue-list');
    if (!el) return;
    // 拉取 agent 在线状态（不阻塞队列渲染）
    refreshAgentStatus();
    try {
        const d = await $get('/agent/jobs?limit=10');
        const jobs = d.jobs || [];
        // 有等待/处理中的任务时，10 秒后自动刷新，让用户看到进度
        const hasActive = jobs.some(j => j.status === 'pending' || j.status === 'claimed');
        if (_agentQueueTimer) { clearTimeout(_agentQueueTimer); _agentQueueTimer = null; }
        if (hasActive && document.getElementById('agent-queue-list')) {
            _agentQueueTimer = setTimeout(refreshAgentQueue, 10000);
        }
        if (!jobs.length) {
            el.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:13px">暂无代理任务</div>';
            return;
        }
        const statusMap = {
            pending: '<span class="badge badge-warning">⏳ 等待</span>',
            claimed: '<span class="badge" style="background:rgba(59,130,246,0.1);color:#3b82f6">🔄 处理中</span>',
            success: '<span class="badge badge-success">✅ 成功</span>',
            failed: '<span class="badge badge-danger">❌ 失败</span>',
        };
        const platMap = { douyin: '🎵抖音', xiaohongshu: '📕小红书', wechat_channel: '📹视频号' };
        el.innerHTML = `<table style="width:100%;font-size:12px;border-collapse:collapse">
            <thead><tr style="border-bottom:2px solid var(--border)">
                <th style="text-align:left;padding:8px 6px;color:var(--text-muted);font-weight:500">ID</th>
                <th style="text-align:left;padding:8px 6px;color:var(--text-muted);font-weight:500">平台</th>
                <th style="text-align:left;padding:8px 6px;color:var(--text-muted);font-weight:500">标题</th>
                <th style="text-align:left;padding:8px 6px;color:var(--text-muted);font-weight:500">状态</th>
                <th style="text-align:left;padding:8px 6px;color:var(--text-muted);font-weight:500">时间</th>
                <th style="text-align:left;padding:8px 6px;color:var(--text-muted);font-weight:500">结果</th>
            </tr></thead>
            <tbody>${jobs.map(j => `
                <tr style="border-bottom:1px solid var(--border)">
                    <td style="padding:8px 6px;color:var(--text-muted)">#${j.id}</td>
                    <td style="padding:8px 6px">${platMap[j.platform]||j.platform||'-'}</td>
                    <td style="padding:8px 6px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(j.title||'')}">${escapeHtml(j.title||'-')}</td>
                    <td style="padding:8px 6px">${statusMap[j.status]||j.status}</td>
                    <td style="padding:8px 6px;color:var(--text-muted);font-size:11px">${j.created_at?new Date(j.created_at).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'-'}</td>
                    <td style="padding:8px 6px;font-size:11px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                        ${j.result_url ? `<a href="${j.result_url}" target="_blank" style="color:var(--fire-1)">查看帖子</a>` : ''}
                        ${j.error ? `<span style="color:var(--danger)">${escapeHtml(j.error.substring(0,80))}</span>` : ''}
                        ${!j.result_url && !j.error ? '-' : ''}
                    </td>
                </tr>
            `).join('')}</tbody>
        </table>`;
    } catch(e) {
        el.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:13px">加载失败</div>';
    }
}

// 本地 agent 在线状态徽标
async function refreshAgentStatus() {
    const badge = document.getElementById('agent-online-badge');
    if (!badge) return;
    try {
        const d = await $get('/agent/status');
        const agents = d.agents || [];
        const online = agents.filter(a => a.online);
        if (online.length) {
            const platMap = { douyin: '🎵抖音', xiaohongshu: '📕小红书' };
            const plats = [...new Set(online.flatMap(a => a.platforms || []))].map(p => platMap[p] || p).join(' ');
            badge.innerHTML = `<span class="badge badge-success" style="font-size:10px" title="${online.map(a => a.agent_id + (a.version ? ' v' + a.version : '')).join('\n')}">🟢 Agent 在线${plats ? ' · ' + plats : ''}</span>`;
        } else {
            badge.innerHTML = '<span class="badge badge-gray" style="font-size:10px" title="查看使用指南，在你电脑上启动本地发布 Agent">⚪ Agent 离线</span>';
        }
    } catch(e) { /* 未登录等情况静默 */ }
}

// 本地发布 Agent 使用指南
function showAgentGuide() {
    const old = document.getElementById('modal-agent-guide');
    if (old) old.remove();
    const html = `
        <div id="modal-agent-guide" class="modal-overlay" data-dynamic="true" onclick="if(event.target.id==='modal-agent-guide')closeM('modal-agent-guide')">
            <div class="modal" style="max-width:560px;max-height:85vh;overflow-y:auto">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                    <h3 style="margin:0">🏠 本地发布 Agent 使用指南</h3>
                    <button onclick="closeM('modal-agent-guide')" style="background:transparent;border:none;font-size:22px;cursor:pointer;color:var(--text-muted)">×</button>
                </div>
                <div style="font-size:13px;color:var(--text-secondary);line-height:1.8">
                    <p style="margin:0 0 10px">本地发布 Agent 是一个跑在你自己电脑上的小程序：平台把发布任务放进队列，Agent 自动领取后，用你电脑的本地网络 + 真实浏览器把内容发布到抖音/小红书，发布流量走你电脑的公网出口。</p>
                    <div style="background:var(--bg-input);border-radius:8px;padding:12px 14px;margin-bottom:10px">
                        <strong>① 下载安装包</strong><br>
                        <a href="javascript:void(0)" onclick="downloadAgentPkg()" style="color:var(--fire-1);font-weight:600;cursor:pointer">⬇️ 下载 hotai-local-agent.zip</a><br>
                        <span style="font-size:12px;color:var(--text-muted)">解压到任意目录（电脑上需已安装 Node.js 18+）</span>
                    </div>
                    <div style="background:var(--bg-input);border-radius:8px;padding:12px 14px;margin-bottom:10px">
                        <strong>② 首次安装（只做一次）</strong>
                        <pre style="background:var(--bg-primary);padding:8px 10px;border-radius:6px;font-size:12px;margin:6px 0 0;overflow-x:auto">cd hotai-local-agent
npm run setup</pre>
                    </div>
                    <div style="background:var(--bg-input);border-radius:8px;padding:12px 14px;margin-bottom:10px">
                        <strong>③ 启动并保持运行</strong>
                        <pre style="background:var(--bg-primary);padding:8px 10px;border-radius:6px;font-size:12px;margin:6px 0 0;overflow-x:auto">npm start</pre>
                        <span style="font-size:12px;color:var(--text-muted)">首次启动会打开浏览器，用抖音/小红书 APP 扫码登录一次即可，登录态保存在本地。启动后本页「Agent 在线」徽标会变绿。</span>
                    </div>
                    <div style="background:var(--bg-input);border-radius:8px;padding:12px 14px">
                        <strong>④ 开始发布</strong><br>
                        <span style="font-size:12px">在「内容管理」对抖音/小红书内容点 <b>🏠 本地发布</b>，任务入队后 Agent 约 10 秒内自动领取发布，结果实时显示在下方队列里。</span>
                    </div>
                </div>
                <div style="margin-top:14px;display:flex;justify-content:flex-end">
                    <button class="btn btn-outline" onclick="closeM('modal-agent-guide')">关闭</button>
                </div>
            </div>
        </div>`;
    document.body.insertAdjacentHTML('beforeend', html);
    document.getElementById('modal-agent-guide').classList.add('show');
}

// 带登录态下载本地 agent 安装包（blob 方式，<a> 直链不会带 JWT）
async function downloadAgentPkg() {
    try {
        const r = await fetch(API + '/agent/download', { headers: _authHeaders() });
        if (r.status === 401) { _handle401(); toast('请登录后下载', 'err'); return; }
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hotai-local-agent.zip';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        toast('✅ 安装包已开始下载', 'ok');
    } catch (e) { toast('下载失败: ' + e.message, 'err'); }
}

// 带筛选跳转
function navToFilter(pageName, filter) {
    window._nextFilter = filter;
    go(pageName);
    setTimeout(() => {
        const tabs = document.querySelectorAll('.tab');
        tabs.forEach(t => {
            if (t.textContent.includes(statusTxt(filter))) t.click();
        });
    }, 200);
}

// === 模型设置 ===
// admin 走 /admin/models（全局）；普通用户(user)配置自己的隔离参数走 /my/models；运营(operator)使用全局配置但前端不暴露模型页面
function _modelsEndpoint() {
    return isAdmin() ? '/admin/models' : '/my/models';
}
async function pgModels(el) {
    // 运营用户不能查看/修改模型配置，提示联系管理员
    if (_AUTH_USER && _AUTH_USER.role === 'operator') {
        el.innerHTML = '<div class="empty-state"><div class="empty-icon">🔒</div><h3>模型设置为管理员专属</h3><p>运营用户使用全局模型配置，如需调整请联系管理员</p></div>';
        return;
    }
    el.innerHTML = '<div class="spinner"></div>';
    let cfg = {};
    try { cfg = await $get(_modelsEndpoint()); } catch(e) { cfg = { providers: {} }; }

    const providers = cfg.providers || {};
    const modelOptions = {
        text: [
            {value: 'tencent_token_plan', name: '🌟 Token Plan 生文', desc: '通用/Hy 套餐 · GLM-5.1/Hy3 等', recommended: true},
            {value: 'tencent_vod_text', name: 'VOD AIGC 生文', desc: 'GPT-5/Gemini/Claude 等'},
            {value: 'doubao', name: '豆包/火山方舟', desc: '字节跳动大模型'},
            {value: 'siliconflow', name: '硅基流动', desc: 'DeepSeek V3 免费额度'},
            {value: 'hunyuan', name: '混元', desc: '自研大模型'},
            {value: 'openai', name: 'OpenAI', desc: 'GPT-4o / 需自备Key'},
            {value: 'pollinations', name: 'Pollinations', desc: '免费 · 无需Key · 兜底'},
        ],
        image: [
            {value: 'tencent_vod_aigc', name: 'VOD AIGC (image-2/可灵/Hunyuan等)', desc: '一站式 · 多模型可选', recommended: true},
            {value: 'hunyuan_image_v3', name: 'Hunyuan-Image v3 直连', desc: '混元生图3.0 OpenAI兼容'},
            {value: 'pollinations', name: 'Pollinations', desc: '免费 · 速度快'},
        ],
        video: [
            {value: 'tencent_vod_aigc', name: 'VOD AIGC (可灵/Vidu/海螺/混元等)', desc: '一站式 · 多模型可选', recommended: true},
            {value: 'doubao_seedance', name: '豆包 Seedance', desc: '字节视频模型 · 火山方舟'},
            {value: 'tencent_mps', name: 'MPS', desc: '转码/截图/水印（非生成）'},
        ]
    };

    el.innerHTML = `
        <div class="page-header">
            <div><h2>模型设置</h2><p class="desc">${isAdmin()?'选择并配置文案、图片、视频生成模型（全局）':'配置你自己的文案、图片、视频生成模型（仅对你生效，不影响他人）'}</p></div>
            <button class="btn btn-primary btn-lg" onclick="saveModels()">保存全部配置</button>
        </div>

        <!-- 三种生成类型 -->
        <div class="grid-3" style="margin-bottom:28px">
            ${['text', 'image', 'video'].map(type => {
                const labels = {text:'文案生成', image:'图片生成', video:'视频生成'};
                const icons = {text:'✍️', image:'🎨', video:'🎬'};
                const currentKey = type === 'text' ? 'text_model' : type === 'image' ? 'image_model' : 'video_model';
                const current = cfg[currentKey];
                return `
                <div class="card">
                    <div class="card-title">
                        <span style="font-size:20px">${icons[type]}</span>
                        ${labels[type]}
                    </div>
                    <div style="display:flex;flex-direction:column;gap:10px">
                        ${modelOptions[type].map(opt => `
                            <label style="display:flex;align-items:center;gap:10px;padding:12px;border:1px solid ${current===opt.value?'var(--fire-1)':'var(--border)'};border-radius:10px;cursor:pointer;background:${current===opt.value?'var(--accent-light)':'transparent'};transition:all 0.15s">
                                <input type="radio" name="${currentKey}" value="${opt.value}" ${current===opt.value?'checked':''} onchange="selectModel('${currentKey}','${opt.value}')" style="width:16px;height:16px;accent-color:var(--fire-1)">
                                <div style="flex:1">
                                    <div style="font-size:13px;font-weight:600;color:var(--text-primary)">${opt.name} ${opt.recommended?'<span class="badge badge-success" style="margin-left:6px">推荐</span>':''}</div>
                                    <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${opt.desc}</div>
                                </div>
                            </label>
                        `).join('')}
                    </div>
                </div>`;
            }).join('')}
        </div>

        <!-- 详细配置 -->
        <div class="card">
            <div class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v6m0 6v6"/></svg>
                Provider 凭证配置
            </div>
            <p style="font-size:12px;color:var(--text-muted);margin-bottom:20px">为各个模型服务商配置 API Key 后即可使用。</p>

            <div class="grid-2">
                ${renderTokenPlanCard(providers.tencent_token_plan || {})}
                ${renderVodTextCard(providers.tencent_vod_text || {})}
                ${renderVodAigcCard(providers.tencent_vod_aigc)}
                ${renderMpsCard(providers.tencent_mps)}
                ${renderHunyuanImageV3Card(providers.hunyuan_image_v3)}
                ${renderSeedanceCard(providers.doubao_seedance)}
                ${renderProviderCard('doubao', '豆包/火山方舟', providers.doubao, 'api_key')}
                ${renderProviderCard('siliconflow', '硅基流动', providers.siliconflow, 'api_key')}
                ${renderProviderCard('hunyuan', '混元', providers.hunyuan, 'api_key')}
                ${renderProviderCard('openai', 'OpenAI', providers.openai, 'api_key')}
            </div>
        </div>

        <!-- 使用说明 -->
        <div class="card" style="margin-top:24px">
            <div class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--fire-1)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                使用说明
            </div>
            <div style="font-size:13px;color:var(--text-secondary);line-height:2">
                <p>• <strong>文案生成</strong>：AI对话助手、帖子正文生成。未配置时自动降级到 Pollinations 免费接口</p>
                <p>• <strong>图片生成</strong>：AI创作页面、轮播图生成。优先使用 VOD AIGC 选定的模型，超时或失败兜底到 Pollinations</p>
                <p>• <strong>视频生成</strong>：用于视频笔记创作。优先 VOD AIGC（可灵/Vidu/海螺/混元等）</p>
                <p>• <strong>Token Plan 生文（推荐）</strong>：个人版订阅套餐，一份通用套餐覆盖 GLM-5.1/Kimi-K2.5/MiniMax/DeepSeek-V4 等；Hy 套餐专供 Hy3 preview。共用同一 API Key（sk-tp-xxx），按 Model ID 自动路由扣减</p>
                <p>• <strong>VOD AIGC 生文</strong>：一站式 AIGC 接口，支持 GPT-5/Gemini/Claude/Kimi 等模型。填 API Token + 选模型即可</p>
                <p>• <strong>VOD AIGC 生图和视频</strong>：一站式接入 image-2(OG) / 可灵(Kling) / Vidu / 海螺(Hailuo) / 混元 / PixVerse 等多个模型。填 SecretId/SecretKey + 选模型即可</p>
                <p>• <strong>MPS 媒体处理</strong>：视频转码/截图/水印。需要 SecretId/SecretKey</p>
                <p>• <strong>Hunyuan-Image v3 直连</strong>：混元生图3.0 OpenAI兼容接口，需自备 API Key</p>
                <p>• <strong>豆包 Seedance</strong>：字节视频生成模型，文生视频+图生视频。火山方舟账户需 ≥200 元</p>
            </div>
        </div>
    `;

}

function renderProviderCard(key, name, cfg, keyField) {
    cfg = cfg || {};
    return `
        <div style="padding:18px;border:1px solid var(--border);border-radius:12px;background:var(--bg-input)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h4 style="font-size:14px;font-weight:700">${name}</h4>
                <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                    <input type="checkbox" data-prov="${key}" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                    启用
                </label>
            </div>
            <div class="form-group" style="margin-bottom:10px">
                <label>API Key</label>
                <input type="password" data-prov="${key}" data-field="${keyField}" value="${cfg[keyField]||''}" placeholder="${cfg[keyField]?'已配置 (脱敏显示)':'粘贴你的 API Key'}">
            </div>
            <div class="form-group" style="margin-bottom:10px">
                <label>Base URL</label>
                <input type="text" data-prov="${key}" data-field="base_url" value="${cfg.base_url||''}">
            </div>
            <div class="form-group" style="margin-bottom:10px">
                <label>模型</label>
                <input type="text" data-prov="${key}" data-field="model" value="${cfg.model||''}">
            </div>
            <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('${key}')">测试连通性</button>
            <div id="test-${key}" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        </div>`;
}

function renderVodTextCard(cfg) {
    cfg = cfg || {};
    const key = 'tencent_vod_text';
    const models = [
        // OpenAI 系
        {g:'OpenAI GPT', items: ['gpt-5.5','gpt-5.4-pro','gpt-5.4','gpt-5.4-mini','gpt-5.2','gpt-5.1','gpt-5.1-chat','gpt-5-chat','gpt-5-nano','gpt-4o']},
        // Gemini
        {g:'Google Gemini', items: ['gemini-3.1-pro-preview','gemini-3.1-flash-lite-preview','gemini-3-pro-preview','gemini-3-flash-preview','gemini-2.5-pro','gemini-2.5-flash']},
        // Claude (CD = Claude)
        {g:'Anthropic Claude', items: ['cd-opus-4.7','cd-sonnet-4.6','cd-opus-4.6','cd-opus-4.5','cd-haiku-4.5']},
        // Grok
        {g:'xAI Grok', items: ['gk-4-1-fast-reasoning']},
        // 国产
        {g:'国产模型', items: ['kimi','deepseek','minimax']},
    ];
    const optGroups = `<option value="" ${!cfg.model?'selected':''}>— 请选择模型 —</option>` + models.map(g => `
        <optgroup label="${g.g}">
            ${g.items.map(m => `<option value="${m}" ${cfg.model===m?'selected':''}>${m}</option>`).join('')}
        </optgroup>`).join('');
    return `
    <div style="padding:18px;border:2px solid var(--fire-1);border-radius:12px;background:linear-gradient(135deg,rgba(255,107,53,0.08),rgba(255,77,26,0.04))">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h4 style="font-size:14px;font-weight:700">🌟 VOD AIGC 生文</h4>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                <input type="checkbox" data-prov="${key}" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                启用
            </label>
        </div>
        <div class="form-group" style="margin-bottom:10px">
            <label>API Token <span style="color:var(--text-muted);font-size:10px">VOD 控制台 → API Key 管理 申请</span></label>
            <input type="password" data-prov="${key}" data-field="api_key" value="${cfg.api_key||''}" placeholder="${cfg.api_key?'已配置 (脱敏)':'粘贴 VOD AIGC API Token'}">
        </div>
        <div class="form-group" style="margin-bottom:10px">
            <label>Base URL</label>
            <input type="text" data-prov="${key}" data-field="base_url" value="${cfg.base_url||''}" placeholder="https://text-aigc.vod-qcloud.com/v1">
        </div>
        <div class="form-group" style="margin-bottom:10px">
            <label>模型</label>
            <select data-prov="${key}" data-field="model" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-input);color:var(--text-primary)">
                ${optGroups}
            </select>
        </div>
        <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('${key}')">测试连通性</button>
        <div id="test-${key}" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        <p style="font-size:10px;color:var(--text-muted);margin-top:8px;line-height:1.5">
            📖 <a href="https://cloud.tencent.com/document/product/266" target="_blank" style="color:var(--fire-1)">官方文档</a>　
            🔑 <a href="https://console.cloud.tencent.com/vod" target="_blank" style="color:var(--fire-1)">VOD 控制台</a><br>
            支持流式（SSE）、推理拆分（reasoning_split）、SubAppId 子应用；OpenAI/Anthropic/Responses 三种协议。
        </p>
    </div>`;
}

function renderBuddyCloudCard(key, name, cfg) {
    cfg = cfg || {};
    return `
        <div style="padding:18px;border:1px solid var(--fire-1);border-radius:12px;background:rgba(255,107,53,0.05)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <h4 style="font-size:14px;font-weight:700;display:flex;align-items:center;gap:6px">
                    ${name}
                    <span class="badge badge-success" style="font-size:10px">内置凭证</span>
                </h4>
            </div>
            <p style="font-size:12px;color:var(--text-secondary);line-height:1.6">${cfg.description||'使用 WorkBuddy 统一凭证，无需配置'}</p>
            <div style="display:flex;align-items:center;gap:6px;color:var(--success);font-size:12px;margin-top:12px">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                已就绪，可直接使用
            </div>
        </div>`;
}

function renderMpsCard(cfg) {
    cfg = cfg || {};
    return `
        <div style="padding:18px;border:1px solid var(--border);border-radius:12px;background:var(--bg-input)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h4 style="font-size:14px;font-weight:700">MPS · 媒体处理</h4>
                <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                    <input type="checkbox" data-prov="tencent_mps" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                    启用
                </label>
            </div>
            <p style="font-size:11px;color:var(--text-muted);margin-bottom:10px">视频转码、截图、水印、AI内容分析</p>
            <div class="form-row">
                <div class="form-group" style="margin-bottom:10px">
                    <label>SecretId</label>
                    <input type="password" data-prov="tencent_mps" data-field="secret_id" value="${cfg.secret_id||''}" placeholder="AKIDxxxxx">
                </div>
                <div class="form-group" style="margin-bottom:10px">
                    <label>SecretKey</label>
                    <input type="password" data-prov="tencent_mps" data-field="secret_key" value="${cfg.secret_key||''}" placeholder="xxxxx">
                </div>
            </div>
            <div class="form-row">
                <div class="form-group" style="margin-bottom:10px">
                    <label>Region</label>
                    <input type="text" data-prov="tencent_mps" data-field="region" value="${cfg.region||''}" placeholder="ap-guangzhou">
                </div>
                <div class="form-group" style="margin-bottom:10px">
                    <label>SubAppId</label>
                    <input type="text" data-prov="tencent_mps" data-field="sub_app_id" value="${cfg.sub_app_id||''}" placeholder="可选">
                </div>
            </div>
            <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('tencent_mps')">测试连通性</button>
            <div id="test-tencent_mps" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        </div>`;
}

function renderVodAigcCard(cfg) {
    cfg = cfg || {};
    const imgModel = cfg.image_model || '';
    const imgVersion = cfg.image_version || '';
    const vidModel = cfg.video_model || '';
    const vidVersion = cfg.video_version || '';
    // 各模型可选版本（与后端 VOD_AIGC_MODEL_VERSIONS 一致，对齐 2026-06 接入指南）
    const VER_MAP = {
        OG: ['image2_high', 'image2_medium', 'image2_low'],
        Hunyuan: ['3.0', '2.5'],
        GG: ['image_3.0', 'image_2.0'],
        SI: ['5.0-lite', '4.5'],
        Qwen: ['image_2'],
        Kling: ['3.0', '3.0-Omni', '3.0-turbo', 'yin'],
        Vidu: ['q3-pro', 'q3', 'q3-turbo', 'q2'],
        Hailuo: ['2.3', '2.3-fast', '02'],
        PixVerse: ['v6', 'v5.6', 'c1'],
        Mingmou: ['1.0'],
        Jimeng: ['4.0', '3.0pro'],
        GV: ['3.1', '3.1-fast', '3.1-lite'],
        OS: ['2.0'],
        H2: ['1.1'],
        Wan: ['2.2'],
        MJ: ['v8.1', 'v7'],
        VS: ['2.0', '2.0-fast'],
    };
    const renderVer = (model, current, dataField) => {
        const opts = VER_MAP[model] || [];
        const cur = current || opts[0] || '';
        return `<select data-prov="tencent_vod_aigc" data-field="${dataField}" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-card);color:var(--text-primary);font-size:12px">
            ${opts.map(v => `<option value="${v}" ${cur===v?'selected':''}>${v}</option>`).join('')}
        </select>`;
    };
    setTimeout(() => {
        const imgSel = document.querySelector('select[data-prov="tencent_vod_aigc"][data-field="image_model"]');
        const vidSel = document.querySelector('select[data-prov="tencent_vod_aigc"][data-field="video_model"]');
        if (imgSel) imgSel.addEventListener('change', () => {
            const m = imgSel.value;
            const ver = document.getElementById('vod-img-version-wrap');
            if (ver) ver.innerHTML = renderVer(m, (VER_MAP[m]||[''])[0], 'image_version');
        });
        if (vidSel) vidSel.addEventListener('change', () => {
            const m = vidSel.value;
            const ver = document.getElementById('vod-vid-version-wrap');
            if (ver) ver.innerHTML = renderVer(m, (VER_MAP[m]||[''])[0], 'video_version');
        });
    }, 100);
    return `
        <div style="padding:18px;border:1px solid var(--fire-1);border-radius:12px;background:rgba(255,107,53,0.05)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h4 style="font-size:14px;font-weight:700;display:flex;align-items:center;gap:6px">
                    VOD · AIGC 生图和视频
                    <span class="badge" style="font-size:10px;background:rgba(255,107,53,0.15);color:var(--fire-1)">多模型</span>
                </h4>
                <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                    <input type="checkbox" data-prov="tencent_vod_aigc" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                    启用
                </label>
            </div>
            <p style="font-size:11px;color:var(--text-muted);margin-bottom:10px">
                一站式接入 image-2(OG) / 可灵(Kling) / Vidu / 海螺(Hailuo) / 混元 / PixVerse 等多个模型 · 
                <a href="https://console.cloud.tencent.com/vod/aigc" target="_blank" style="color:var(--fire-1)">控制台 ↗</a>
                · <a href="https://cloud.tencent.com/document/product/266/126240" target="_blank" style="color:var(--fire-1)">生图文档 ↗</a>
                · <a href="https://cloud.tencent.com/document/api/266/126239" target="_blank" style="color:var(--fire-1)">生视频文档 ↗</a>
            </p>
            <div class="form-row">
                <div class="form-group" style="margin-bottom:10px">
                    <label>SecretId</label>
                    <input type="password" data-prov="tencent_vod_aigc" data-field="secret_id" value="${cfg.secret_id||''}" placeholder="AKIDxxxxx">
                </div>
                <div class="form-group" style="margin-bottom:10px">
                    <label>SecretKey</label>
                    <input type="password" data-prov="tencent_vod_aigc" data-field="secret_key" value="${cfg.secret_key||''}" placeholder="xxxxx">
                </div>
            </div>
            <div class="form-row">
                <div class="form-group" style="margin-bottom:10px">
                    <label>Region</label>
                    <input type="text" data-prov="tencent_vod_aigc" data-field="region" value="${cfg.region||''}" placeholder="ap-guangzhou">
                </div>
                <div class="form-group" style="margin-bottom:10px">
                    <label>SubAppId（可选）</label>
                    <input type="text" data-prov="tencent_vod_aigc" data-field="sub_app_id" value="${cfg.sub_app_id||''}" placeholder="VOD子应用ID">
                </div>
            </div>
            <div style="margin:12px 0;padding:12px;background:var(--bg-input);border-radius:8px">
                <p style="font-size:12px;font-weight:600;color:var(--text-primary);margin-bottom:8px">🎨 生图模型</p>
                <div class="form-row">
                    <div class="form-group" style="margin-bottom:8px">
                        <label style="font-size:11px">模型</label>
                        <select data-prov="tencent_vod_aigc" data-field="image_model" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-card);color:var(--text-primary);font-size:12px">
                            <option value="" ${!imgModel?'selected':''}>— 请选择 —</option>
                            <option value="OG" ${imgModel==='OG'?'selected':''}>OG (image-2)</option>
                            <option value="Hunyuan" ${imgModel==='Hunyuan'?'selected':''}>Hunyuan (混元3.0)</option>
                            <option value="GG" ${imgModel==='GG'?'selected':''}>GG</option>
                            <option value="SI" ${imgModel==='SI'?'selected':''}>SI</option>
                            <option value="Qwen" ${imgModel==='Qwen'?'selected':''}>Qwen (通义万相)</option>
                            <option value="Kling" ${imgModel==='Kling'?'selected':''}>Kling (可灵生图)</option>
                            <option value="Vidu" ${imgModel==='Vidu'?'selected':''}>Vidu (生图)</option>
                            <option value="Jimeng" ${imgModel==='Jimeng'?'selected':''}>Jimeng (即梦生图)</option>
                            <option value="MJ" ${imgModel==='MJ'?'selected':''}>MJ (Midjourney)</option>
                        </select>
                    </div>
                    <div class="form-group" style="margin-bottom:8px">
                        <label style="font-size:11px">版本</label>
                        <div id="vod-img-version-wrap">${renderVer(imgModel, imgVersion, 'image_version')}</div>
                    </div>
                </div>
                <p style="font-size:10px;color:var(--text-muted);margin-top:4px">⚠️ 版本必填 · 默认按所选模型自动匹配</p>
            </div>
            <div style="margin:0 0 12px;padding:12px;background:var(--bg-input);border-radius:8px">
                <p style="font-size:12px;font-weight:600;color:var(--text-primary);margin-bottom:8px">🎬 生视频模型</p>
                <div class="form-row">
                    <div class="form-group" style="margin-bottom:8px">
                        <label style="font-size:11px">模型</label>
                        <select data-prov="tencent_vod_aigc" data-field="video_model" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-card);color:var(--text-primary);font-size:12px">
                            <option value="" ${!vidModel?'selected':''}>— 请选择 —</option>
                            <option value="Kling" ${vidModel==='Kling'?'selected':''}>🔊 Kling (可灵)</option>
                            <option value="Vidu" ${vidModel==='Vidu'?'selected':''}>🔊 Vidu</option>
                            <option value="Hailuo" ${vidModel==='Hailuo'?'selected':''}>🔊 Hailuo (海螺)</option>
                            <option value="Hunyuan" ${vidModel==='Hunyuan'?'selected':''}>Hunyuan (混元)</option>
                            <option value="PixVerse" ${vidModel==='PixVerse'?'selected':''}>🔊 PixVerse</option>
                            <option value="Mingmou" ${vidModel==='Mingmou'?'selected':''}>Mingmou (鸣眸)</option>
                            <option value="Jimeng" ${vidModel==='Jimeng'?'selected':''}>Jimeng (即梦)</option>
                            <option value="GV" ${vidModel==='GV'?'selected':''}>🔊 GV</option>
                            <option value="OS" ${vidModel==='OS'?'selected':''}>🔊 OS (Sora)</option>
                            <option value="H2" ${vidModel==='H2'?'selected':''}>H2</option>
                            <option value="Wan" ${vidModel==='Wan'?'selected':''}>Wan</option>
                            <option value="VS" ${vidModel==='VS'?'selected':''}>🔊 VS (腾研)</option>
                        </select>
                    </div>
                    <div class="form-group" style="margin-bottom:8px">
                        <label style="font-size:11px">版本</label>
                        <div id="vod-vid-version-wrap">${renderVer(vidModel, vidVersion, 'video_version')}</div>
                    </div>
                </div>
            </div>
            <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('tencent_vod_aigc')">测试连通性</button>
            <div id="test-tencent_vod_aigc" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        </div>`;
}

function renderHunyuanImageV3Card(cfg) {
    cfg = cfg || {};
    return `
        <div style="padding:18px;border:1px solid var(--fire-1);border-radius:12px;background:rgba(255,107,53,0.05)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h4 style="font-size:14px;font-weight:700;display:flex;align-items:center;gap:6px">
                    Hunyuan-Image v3
                    <span class="badge" style="font-size:10px;background:rgba(255,107,53,0.15);color:var(--fire-1)">image-2</span>
                </h4>
                <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                    <input type="checkbox" data-prov="hunyuan_image_v3" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                    启用
                </label>
            </div>
            <p style="font-size:11px;color:var(--text-muted);margin-bottom:10px">
                混元生图3.0 · OpenAI兼容直连 ·
                <a href="https://cloud.tencent.com.cn/document/product/1823/130080" target="_blank" style="color:var(--fire-1)">文档 ↗</a>
                · <a href="https://console.cloud.tencent.com/" target="_blank" style="color:var(--fire-1)">控制台 ↗</a>
            </p>
            <div class="form-group" style="margin-bottom:10px">
                <label>API Key</label>
                <input type="password" data-prov="hunyuan_image_v3" data-field="api_key" value="${cfg.api_key||''}" placeholder="${cfg.api_key?'已配置 (脱敏)':'sk-... cloudai 接入管理页创建'}">
            </div>
            <div class="form-row">
                <div class="form-group" style="margin-bottom:10px">
                    <label>Base URL</label>
                    <input type="text" data-prov="hunyuan_image_v3" data-field="base_url" value="${cfg.base_url||''}" placeholder="https://api.cloudai.tencent.com/v1/aiart">
                </div>
                <div class="form-group" style="margin-bottom:10px">
                    <label>模型</label>
                    <input type="text" data-prov="hunyuan_image_v3" data-field="model" value="${cfg.model||''}" placeholder="HY-Image-V3.0">
                </div>
            </div>
            <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('hunyuan_image_v3')">测试连通性</button>
            <div id="test-hunyuan_image_v3" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        </div>`;
}

function renderSeedanceCard(cfg) {
    cfg = cfg || {};
    return `
        <div style="padding:18px;border:1px solid var(--fire-1);border-radius:12px;background:rgba(255,107,53,0.05)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h4 style="font-size:14px;font-weight:700;display:flex;align-items:center;gap:6px">
                    豆包 Seedance
                    <span class="badge" style="font-size:10px;background:rgba(255,107,53,0.15);color:var(--fire-1)">视频生成</span>
                </h4>
                <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                    <input type="checkbox" data-prov="doubao_seedance" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                    启用
                </label>
            </div>
            <p style="font-size:11px;color:var(--text-muted);margin-bottom:10px">
                字节最新视频生成 · 文/图生视频 · 视频编辑 · 
                <a href="https://www.volcengine.com/docs/82379/2291680" target="_blank" style="color:var(--fire-1)">文档 ↗</a>
                · <a href="https://console.volcengine.com/ark" target="_blank" style="color:var(--fire-1)">方舟控制台 ↗</a>
            </p>
            <p style="font-size:11px;color:var(--warning);margin-bottom:10px;padding:6px 8px;background:rgba(255,193,7,0.08);border-radius:6px;border:1px solid rgba(255,193,7,0.2)">
                ⚠️ 需账户余额 ≥ 200 元 或购买资源包后才能开通视频生成
            </p>
            <div class="form-group" style="margin-bottom:10px">
                <label>API Key（火山方舟）</label>
                <input type="password" data-prov="doubao_seedance" data-field="api_key" value="${cfg.api_key||''}" placeholder="${cfg.api_key?'已配置 (脱敏)':'方舟控制台获取'}">
            </div>
            <div class="form-row">
                <div class="form-group" style="margin-bottom:10px">
                    <label>Base URL</label>
                    <input type="text" data-prov="doubao_seedance" data-field="base_url" value="${cfg.base_url||''}" placeholder="https://ark.cn-beijing.volces.com/api/v3">
                </div>
                <div class="form-group" style="margin-bottom:10px">
                    <label>模型</label>
                    <select data-prov="doubao_seedance" data-field="model" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-input);color:var(--text-primary);font-size:13px">
                        <option value="" ${!cfg.model?'selected':''}>— 请选择 —</option>
                        <option value="doubao-seedance-2.0" ${cfg.model==='doubao-seedance-2.0'?'selected':''}>seedance-2.0（最新）</option>
                        <option value="doubao-seedance-2.0-fast" ${cfg.model==='doubao-seedance-2.0-fast'?'selected':''}>seedance-2.0-fast（快速）</option>
                        <option value="doubao-seedance-1-0-pro" ${cfg.model==='doubao-seedance-1-0-pro'?'selected':''}>seedance-1.0-pro</option>
                        <option value="doubao-seedance-1-0-lite" ${cfg.model==='doubao-seedance-1-0-lite'?'selected':''}>seedance-1.0-lite</option>
                    </select>
                </div>
            </div>
            <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('doubao_seedance')">测试连通性</button>
            <div id="test-doubao_seedance" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        </div>`;
}

function renderTokenPlanCard(cfg) {
    cfg = cfg || {};
    const key = 'tencent_token_plan';
    const models = [
        {g:'通用 Token Plan（一份套餐覆盖以下模型）', items: [
            {id:'tc-code-latest', name:'Auto（智能路由）'},
            {id:'deepseek-v4-flash-202605', name:'DeepSeek-V4-Flash 原厂直供'},
            {id:'deepseek-v4-pro-202606', name:'DeepSeek-V4-Pro 原厂直供'},
            {id:'minimax-m2.5', name:'MiniMax-M2.5'},
            {id:'minimax-m2.7', name:'MiniMax-M2.7'},
            {id:'glm-5', name:'GLM-5'},
            {id:'glm-5.1', name:'GLM-5.1'},
            {id:'kimi-k2.5', name:'Kimi-K2.5'},
        ]},
        {g:'Hy Token Plan（专属套餐）', items: [
            {id:'hy3-preview', name:'Hy3 preview'},
        ]},
    ];
    const optGroups = `<option value="" ${!cfg.model?'selected':''}>— 请选择模型 —</option>` + models.map(g => `
        <optgroup label="${g.g}">
            ${g.items.map(m => `<option value="${m.id}" ${cfg.model===m.id?'selected':''}>${m.name}</option>`).join('')}
        </optgroup>`).join('');
    return `
    <div style="padding:18px;border:2px solid var(--fire-1);border-radius:12px;background:linear-gradient(135deg,rgba(255,107,53,0.08),rgba(255,77,26,0.04))">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h4 style="font-size:14px;font-weight:700">🌟 Token Plan 生文</h4>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)">
                <input type="checkbox" data-prov="${key}" data-field="enabled" ${cfg.enabled?'checked':''} style="accent-color:var(--fire-1)">
                启用
            </label>
        </div>
        <p style="font-size:11px;color:var(--text-muted);margin-bottom:10px">
            通用 Token Plan · Hy Token Plan（个人版订阅套餐）· OpenAI 兼容 ·
            <a href="https://cloud.tencent.com/document/product/1823/130119" target="_blank" style="color:var(--fire-1)">快速入门 ↗</a>
            · <a href="https://console.cloud.tencent.com/lkeap/token-plan" target="_blank" style="color:var(--fire-1)">控制台 ↗</a>
        </p>
        <div class="form-group" style="margin-bottom:10px">
            <label>API Key <span style="color:var(--text-muted);font-size:10px">格式 sk-tp-xxx，通用与 Hy 套餐共用</span></label>
            <input type="password" data-prov="${key}" data-field="api_key" value="${cfg.api_key||''}" placeholder="${cfg.api_key?'已配置 (脱敏)':'sk-tp-xxx 控制台生成密钥页获取'}">
        </div>
        <div class="form-group" style="margin-bottom:10px">
            <label>Base URL</label>
            <input type="text" data-prov="${key}" data-field="base_url" value="${cfg.base_url||''}" placeholder="https://api.lkeap.cloud.tencent.com/plan/v3">
        </div>
        <div class="form-group" style="margin-bottom:10px">
            <label>模型</label>
            <select data-prov="${key}" data-field="model" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-input);color:var(--text-primary);font-size:12px">
                ${optGroups}
            </select>
        </div>
        <button class="btn btn-sm btn-outline" style="width:100%" onclick="testProvider('${key}')">测试连通性</button>
        <div id="test-${key}" style="margin-top:8px;font-size:12px;min-height:16px"></div>
        <p style="font-size:10px;color:var(--text-muted);margin-top:8px;line-height:1.5">
            ⚠️ 仅限交互式 AI 工具使用（编程/智能体），禁止自动化脚本/后端服务批量调用<br>
            Lite ¥39起 · Standard ¥78起 · Pro ¥238起 · Max 更高配额 · 新人赠送免费额度
        </p>
    </div>`;
}

async function selectModel(key, value) {
    try {
        await $post(_modelsEndpoint(), {[key]: value});
        toast('已切换默认模型', 'ok');
    } catch(e) { toast('保存失败', 'err'); }
}

async function saveModels() {
    // 收集所有provider输入
    const providers = {};
    document.querySelectorAll('[data-prov]').forEach(el => {
        const prov = el.dataset.prov;
        const field = el.dataset.field;
        if (!providers[prov]) providers[prov] = {};
        if (el.type === 'checkbox') {
            providers[prov][field] = el.checked;
        } else {
            providers[prov][field] = el.value;
        }
    });
    try {
        await $post(_modelsEndpoint(), {providers});
        toast('模型配置已保存', 'ok');
    } catch(e) { toast('保存失败: ' + e.message, 'err'); }
}

async function testProvider(provider) {
    // 先保存当前输入
    await saveModels();
    const box = document.getElementById('test-' + provider);
    box.innerHTML = '<span style="color:var(--text-muted)">测试中...</span>';
    // admin 用 /admin/models/test（全局配置）；其他用户用 /my/models/test（隔离配置）
    const testEp = isAdmin() ? '/admin/models/test' : '/my/models/test';
    try {
        const r = await $post(testEp, {provider});
        if (r.success) {
            box.innerHTML = `<span style="color:var(--success)">✓ ${r.message}</span>`;
        } else {
            box.innerHTML = `<span style="color:var(--danger)">✗ ${r.message}</span>`;
        }
    } catch(e) {
        box.innerHTML = `<span style="color:var(--danger)">✗ ${e.message}</span>`;
    }
}

// === 个人网站账号 ===
function onLoginPlatformChange() {
    const plat = document.getElementById('login-platform').value;
    const isWeb = plat === 'personal_website';
    document.getElementById('scan-section').style.display = isWeb ? 'none' : 'block';
    document.getElementById('website-section').style.display = isWeb ? 'block' : 'none';
}
// 自定义接口 URL / API Key 显隐
document.addEventListener('change', function(e){
    if (e.target && e.target.id === 'web-apitype') {
        const g = document.getElementById('web-custom-ep-group');
        const k = document.getElementById('web-apikey-group');
        if (g) g.style.display = e.target.value === 'custom' ? 'block' : 'none';
        if (k) k.style.display = e.target.value === 'custom' ? 'block' : 'none';
    }
});

function _collectWebsiteConfig() {
    const name = (document.getElementById('login-name').value || '').trim();
    const url = (document.getElementById('web-url').value || '').trim();
    const username = (document.getElementById('web-username').value || '').trim();
    const password = (document.getElementById('web-password').value || '').trim();
    const apiType = document.getElementById('web-apitype').value;
    const customEp = (document.getElementById('web-custom-ep').value || '').trim();
    const apiKey = (document.getElementById('web-apikey').value || '').trim();
    return { name, url, username, password, apiType, customEp, apiKey };
}

async function saveWebsiteAccount() {
    const c = _collectWebsiteConfig();
    if (!c.name) { toast('请填写账号备注名', 'err'); return; }
    if (!c.url || !c.username || !c.password) { toast('请填写网站地址、用户名和密码', 'err'); return; }
    const config = {
        site_url: c.url, username: c.username, password: c.password,
        api_type: c.apiType,
    };
    if (c.apiType === 'custom' && c.customEp) config.custom_endpoint = c.customEp;
    if (c.apiType === 'custom' && c.apiKey) config.api_key = c.apiKey;
    try {
        if (_editingAccountId) {
            // 编辑模式 — PUT 更新
            await $put(`/accounts/${_editingAccountId}`, {
                account_name: c.name,
                account_id: c.url.replace(/^https?:\/\//,'').replace(/\/$/,''),
                config,
            });
            toast('账号已更新', 'ok');
            _editingAccountId = null;
        } else {
            // 新增模式 — POST 创建
            await $post('/accounts', {
                platform: 'personal_website',
                account_name: c.name,
                account_id: c.url.replace(/^https?:\/\//,'').replace(/\/$/,''),
                config,
            });
            toast('个人网站账号已添加', 'ok');
        }
        closeM('modal-login');
        // 刷新账号缓存（确保任务编辑等弹窗能看到新账号）
        try { S.accounts = await $get('/accounts'); } catch(e) {}
        pgAccounts(document.getElementById('app'));
    } catch(e) { toast('保存失败: ' + e.message, 'err'); }
}

async function testWebsiteConn() {
    const c = _collectWebsiteConfig();
    if (!c.url || !c.username || !c.password) { toast('请先填写网站地址、用户名和密码', 'err'); return; }
    toast('正在测试连接…', '');
    try {
        const payload = {
            site_url: c.url, username: c.username, password: c.password, api_type: c.apiType,
            custom_endpoint: c.customEp || '',
        };
        if (c.apiKey) payload.api_key = c.apiKey;
        const r = await $post('/website/test', payload);
        if (r.success) toast('✅ ' + (r.message || '连接成功'), 'ok');
        else toast('❌ ' + (r.message || '连接失败'), 'err');
    } catch(e) { toast('测试失败: ' + e.message, 'err'); }
}

// === 账号登录 ===
async function getLoginQR() {
    const platform = document.getElementById('login-platform').value;
    const name = document.getElementById('login-name').value || (pName(platform) + '账号');
    const area = document.getElementById('qr-area');
    area.innerHTML = `<div class="spinner"></div><p style="font-size:12px;color:var(--text-muted);margin-top:8px">正在创建账号...</p>`;
    try {
        // 1. 创建/查找账号
        let accountId = null;
        try {
            const created = await $post('/accounts', { platform, account_name: name });
            accountId = created.id;
        } catch(e) {
            const list = await $get('/accounts');
            const existing = list.find(a => a.platform === platform);
            if (existing) accountId = existing.id;
            else throw e;
        }
        if (!accountId) throw new Error('账号创建失败');

        // 2. 刷新账号列表（让 scanLogin 能找到新账号的 platform）
        try { S.accounts = await $get('/accounts'); } catch(e) {}

        // 3. 关闭添加弹窗，打开实时扫码界面（与已有账号逻辑一致）
        closeM('modal-login');
        scanLogin(accountId);
    } catch(err) {
        area.innerHTML = `<p style="color:var(--danger);font-size:13px">操作失败：${err.message}</p>`;
    }
}

// === Helpers ===
function pName(p) { return {xiaohongshu:'小红书',douyin:'抖音',wechat_channel:'视频号',personal_website:'个人网站'}[p||'']||'默认'; }
function pEmoji(p) { p=p||'xiaohongshu'; return {xiaohongshu:'📕',douyin:'🎵',wechat_channel:'💬',personal_website:'🌐'}[p]||'📱'; }
function pTag(p) { p=p||'xiaohongshu'; return p==='xiaohongshu'?'xhs':p==='douyin'?'dy':p==='wechat_channel'?'wx':p==='personal_website'?'web':'xhs'; }
function pLogo(p) { p=p||'xiaohongshu'; return p==='xiaohongshu'?'plogo-xhs':p==='douyin'?'plogo-dy':p==='wechat_channel'?'plogo-wx':p==='personal_website'?'plogo-web':'plogo-xhs'; }
function statusTxt(s) { return {draft:'草稿',ai_generating:'生成中',pending_review:'待审核',approved:'已通过',scheduled:'已排期',publishing:'发布中',published:'已发布',failed:'失败',archived:'已归档'}[s]||s; }
function statusCls(s) { return {draft:'badge-gray',published:'badge-success',scheduled:'badge-warning',failed:'badge-danger',pending_review:'badge-info',ai_generating:'badge-info'}[s]||'badge-gray'; }

function openM(id) {
    document.getElementById(id).classList.add('show');
    // 打开账号弹窗时，仅非编辑模式才重置状态
    if (id === 'modal-login' && !_editingAccountId) {
        _editingAccountId = null;
        const btn = document.querySelector('#website-section .btn-primary');
        if (btn) btn.textContent = '添加账号';
        // 清空表单字段
        const fields = ['login-name','web-url','web-username','web-password','web-custom-ep','web-apikey'];
        fields.forEach(fid => { const el = document.getElementById(fid); if (el) el.value = ''; });
        const apitype = document.getElementById('web-apitype');
        if (apitype) apitype.value = 'wordpress';
        const g = document.getElementById('web-custom-ep-group');
        const k = document.getElementById('web-apikey-group');
        if (g) g.style.display = 'none';
        if (k) k.style.display = 'none';
    }
    // 打开 AI 创作时刷新模板列表 + 自动应用从模板页跳转过来的预选
    if (id === 'modal-ai') {
        _refreshTplDropdown();
        _bindAIContentTypeSwitch();
        // 没有 _pendingRefAsset 就清空引用区
        if (!window._pendingRefAsset) {
            _applyRefAssetToForm(null);
        } else {
            // 一次性消费
            _applyRefAssetToForm(window._pendingRefAsset);
            window._pendingRefAsset = null;
        }
        // 清空内容素材选择区
        _clearContentAssets();
    }
}
function closeM(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('show');
    // 关闭扫码弹窗时停止轮询
    if (id === 'modal-scan' || id === 'modal-login') {
        if (_liveInterval) { clearInterval(_liveInterval); _liveInterval = null; }
        // 重置编辑状态
        _editingAccountId = null;
        const btn = document.querySelector('#website-section .btn-primary');
        if (btn) btn.textContent = '添加账号';
    }
    // 仅移除动态注入的 modal（标记 data-dynamic="true"）；
    // 静态写在 HTML 里的 modal（如 modal-edit, modal-ai 等）保留 DOM，避免再次打开时找不到
    if (el.dataset && el.dataset.dynamic === 'true') {
        setTimeout(() => { if (el.parentNode) el.remove(); }, 300);
    }
}

async function _refreshTplDropdown() {
    const sel = document.getElementById('ai-template-select');
    if (!sel) return;
    const platSel = document.querySelector('#modal-ai select[name="platform"]');
    let tpls = [];
    try { tpls = await $get('/templates'); } catch(e) { return; }
    const platLabel = { xiaohongshu: '小红书', douyin: '抖音', wechat_channel: '视频号' };
    const renderForPlatform = (plat) => {
        const list = tpls.filter(t => !plat || t.platform === plat);
        sel.innerHTML = '<option value="">— 不使用模板 —</option>' +
            list.map(t => `<option value="${t.id}">${t.cover_emoji||''} ${t.name} · ${platLabel[t.platform]||t.platform}${t.is_builtin?' (内置)':''}</option>`).join('');
    };
    renderForPlatform(platSel ? platSel.value : '');
    if (platSel) platSel.onchange = () => renderForPlatform(platSel.value);
    // 从模板页跳过来时，预选模板 + 同步平台
    try {
        const pre = sessionStorage.getItem('use_template');
        if (pre) {
            const t = JSON.parse(pre);
            if (platSel) { platSel.value = t.platform; renderForPlatform(t.platform); }
            sel.value = String(t.id);
            // 应用一次后清掉
            sessionStorage.removeItem('use_template');
        }
    } catch(e) {}
}

// 高级创作面板：视频模型联动时长选项（动态从API获取）
let _videoModelCache = null;  // {models: {Kling|3.0: [3,4,...15], ...}, ts: timestamp}

async function _fetchVideoModelConfigs() {
    if (_videoModelCache && (Date.now() - _videoModelCache.ts) < 3600000) return _videoModelCache.models;
    try {
        const r = await $get('/aigc/video/models');
        if (r && r.models) {
            _videoModelCache = {models: r.models, ts: Date.now()};
            return r.models;
        }
    } catch(e) { console.warn('获取视频模型配置失败，使用本地data-durations', e); }
    return null;
}

function _renderDurationSelect(durSel, allowed, cur) {
    durSel.innerHTML = '';
    const isFixed = allowed.length === 1;
    if (isFixed) {
        durSel.disabled = true;
        const o = document.createElement('option');
        o.value = allowed[0]; o.textContent = allowed[0] + 's (固定)';
        durSel.appendChild(o);
    } else if (allowed.length > 5) {
        // 范围型时长（如3~15s），用常用快捷值
        durSel.disabled = false;
        const mn = allowed[0], mx = allowed[allowed.length - 1];
        const quick = allowed.filter(d => [1,2,3,4,5,6,8,10,12,15,16].includes(d));
        quick.forEach(d => {
            const o = document.createElement('option');
            o.value = d; o.textContent = d + 's';
            if (d === cur) o.selected = true;
            durSel.appendChild(o);
        });
        const o = document.createElement('option');
        o.value = '__custom'; o.textContent = '自定义...';
        durSel.appendChild(o);
        durSel.onchange = function() {
            if (durSel.value === '__custom') {
                const v = prompt(`请输入视频时长（${mn}~${mx}秒）:`, cur);
                const n = parseInt(v);
                if (n >= mn && n <= mx && allowed.includes(n)) {
                    let found = false;
                    for (const op of durSel.options) { if (op.value === String(n)) { found = true; break; } }
                    if (!found) {
                        const no = document.createElement('option');
                        no.value = n; no.textContent = n + 's'; no.selected = true;
                        durSel.insertBefore(no, durSel.lastElementChild);
                    } else {
                        durSel.value = n;
                    }
                } else {
                    toast(`${mn}~${mx}秒之间的整数（仅支持API列出的值）`, 'err');
                    durSel.value = String(quick.includes(cur) ? cur : mn);
                }
            }
        };
    } else {
        durSel.disabled = false;
        allowed.forEach(d => {
            const o = document.createElement('option');
            o.value = d; o.textContent = d + 's';
            if (d === cur) o.selected = true;
            durSel.appendChild(o);
        });
        durSel.onchange = null;
    }
    if (!allowed.includes(cur)) {
        durSel.value = String(allowed.includes(5) ? 5 : allowed[0]);
    }
}

async function updateAIModalVideoDuration() {
    const modelSel = document.getElementById('ai-video-model');
    const durSel = document.getElementById('ai-video-duration');
    if (!modelSel || !durSel) return;
    const opt = modelSel.options[modelSel.selectedIndex];
    const modelKey = opt.value; // like "Kling|3.0"
    const cur = parseInt(durSel.value) || 5;

    // 先尝试从API动态缓存获取
    const apiModels = await _fetchVideoModelConfigs();
    if (apiModels && apiModels[modelKey]) {
        _renderDurationSelect(durSel, apiModels[modelKey], cur);
        return;
    }

    // fallback: 从本地 data-durations 属性获取
    const allowed = (opt.dataset.durations || '5,10').split(',').map(Number);
    _renderDurationSelect(durSel, allowed, cur);
}

// 绑定 modal-ai 内 content_type 切换 → 显示对应模型行
function _bindAIContentTypeSwitch() {
    const ctSel = document.querySelector('#modal-ai select[name="content_type"]');
    const imgRow = document.getElementById('ai-image-model-row');
    const vidRow = document.getElementById('ai-video-model-row');
    if (!ctSel || !imgRow || !vidRow) return;
    const apply = () => {
        const ct = ctSel.value;
        if (ct === 'video') {
            imgRow.style.display = 'none';
            vidRow.style.display = '';
        } else {
            imgRow.style.display = '';
            vidRow.style.display = 'none';
        }
    };
    apply();
    ctSel.onchange = apply;
}

function toast(msg, type) {
    const el = document.createElement('div');
    el.className = `toast ${type||''}`;
    el.textContent = msg;
    document.getElementById('toasts').appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

async function togTask(id, active) {
    try { await $put(`/tasks/${id}`, {is_active:active}); toast(active?'任务已恢复':'任务已暂停','ok'); pgTasks(document.getElementById('app')); } catch(e) {}
}

async function doPub(cid) {
    if (!requirePublishRole()) return;
    if (!S.accounts.length) { toast('请先绑定平台账号','err'); return; }
    try { await $post('/publish', {content_id:cid,account_id:S.accounts[0].id,publish_now:true}); toast('发布成功','ok'); } catch(e) { toast('发布失败：'+e.message,'err'); }
}

async function doUpload(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    let ok = 0;
    for (const f of files) {
        const fd = new FormData();
        fd.append('file', f);
        try {
            const r = await fetch(API+'/media/upload', { method: 'POST', headers: _authHeaders(), body: fd });
            if (r.ok) ok++;
        } catch(_) {}
    }
    toast(`上传完成 ${ok}/${files.length}`, 'ok');
    e.target.value = '';
    pgMedia(document.getElementById('app'));
}

async function uploadHero(e) {
    const f = e.target.files[0];
    if (!f) return;
    const title = prompt('为这条精选起个标题：', '精选内容');
    if (title === null) return;
    const tag = prompt('分类标签（如：生活/美食/旅行/治愈）：', '推荐');
    if (tag === null) return;

    const fd = new FormData();
    fd.append('file', f);
    try {
        const r = await fetch(API + `/hero/upload?title=${encodeURIComponent(title)}&tag=${encodeURIComponent(tag)}`, {
            method: 'POST', headers: _authHeaders(), body: fd
        });
        if (!r.ok) throw new Error('上传失败');
        toast('已添加到首页精选 + 同步到素材库', 'ok');
        e.target.value = '';
        pgDash(document.getElementById('app'));
    } catch(err) {
        toast('上传失败：' + err.message, 'err');
    }
}

function goMediaFromHero(id) {
    page = 'media';
    historyPush('media');
    pgMedia(document.getElementById('app'));
    if (id) {
        setTimeout(() => {
            const el = document.querySelector(`[data-asset-id="${id}"]`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 500);
    }
}

async function heroCardEdit(id) {
    try {
        const all = await $get('/media?is_featured=true&limit=200');
        const a = all.find(x => x.id === id);
        if (!a) return;
        const title = prompt('标题', a.title || a.name);
        if (title === null) return;
        const badge = prompt('角标 / 分类标签', a.badge || '推荐');
        if (badge === null) return;
        const order = prompt('显示顺序（数字越小越靠前）', a.sort_order || 0);
        if (order === null) return;
        await $put('/media/' + id, {
            title: title.trim(),
            badge: badge.trim(),
            sort_order: parseInt(order) || 0,
        });
        toast('已更新', 'ok');
        pgDash(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

async function heroCardUnfeature(id) {
    if (!confirm('从首页精选移除？')) return;
    try {
        await $post('/contents/' + id + '/toggle-featured', {});
        toast('已从首页精选移除', 'ok');
        pgDash(document.getElementById('app'));
    } catch(e) { toast(e.message, 'err'); }
}

async function heroMove(id, direction) {
    try {
        const hero = await $get('/hero');
        const images = hero.images || [];
        const ids = images.map(h => h.id).filter(Boolean);
        const idx = ids.indexOf(id);
        if (idx < 0) return;
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= ids.length) return;
        [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
        await $post('/hero/reorder', { ids });
        toast('排序已更新', 'ok');
        pgDash(document.getElementById('app'));
    } catch(e) { toast('排序失败：' + e.message, 'err'); }
}

// === 精选内容翻页轮播（无缝循环） ===
let _heroCarousel = { page: 0, visibleCount: 4, cardW: 237, count: 0, totalPages: 1, timer: null, switching: false };

function initHeroCarousel() {
    const wrap = document.getElementById('hero-carousel-wrap');
    const scroll = document.getElementById('hero-scroll');
    const dotsEl = document.getElementById('hero-dots');
    if (!wrap || !scroll) return;

    // Clean up
    clearInterval(_heroCarousel.timer);
    scroll.querySelectorAll('.hero-card-clone').forEach(c => c.remove());
    scroll.style.transition = 'none';
    scroll.style.transform = 'translateX(0)';

    const cards = scroll.querySelectorAll('.hero-card');
    const count = cards.length;
    _heroCarousel.count = count;
    _heroCarousel.page = 0;
    _heroCarousel.switching = false;

    if (count <= 0) {
        if (dotsEl) dotsEl.innerHTML = '';
        return;
    }

    const cardW = (cards[0].offsetWidth || 224) + 13;
    _heroCarousel.cardW = cardW;

    const wrapW = wrap.offsetWidth;
    const visibleCount = Math.max(1, Math.floor(wrapW / cardW));
    _heroCarousel.visibleCount = visibleCount;

    const totalPages = Math.max(1, Math.ceil(count / visibleCount));
    _heroCarousel.totalPages = totalPages;

    // Clone first page cards at the end for seamless loop
    if (totalPages > 1) {
        const cloneCount = Math.min(visibleCount, count);
        for (let i = 0; i < cloneCount; i++) {
            const clone = cards[i].cloneNode(true);
            clone.classList.add('hero-card-clone');
            clone.removeAttribute('data-hero-idx');
            scroll.appendChild(clone);
        }
    }

    // Build dots
    if (dotsEl) {
        dotsEl.innerHTML = totalPages <= 1 ? '' : Array.from({length: totalPages}, (_, i) =>
            `<button class="hero-dot${i === 0 ? ' active' : ''}" onclick="heroCarouselGoTo(${i})"></button>`
        ).join('');
    }

    // Auto-roll every 5s
    _startHeroAutoRoll(wrap, totalPages);

    // Pause on hover
    wrap.onmouseenter = () => clearInterval(_heroCarousel.timer);
    wrap.onmouseleave = () => _startHeroAutoRoll(wrap, _heroCarousel.totalPages);
}

function _startHeroAutoRoll(wrap, totalPages) {
    clearInterval(_heroCarousel.timer);
    if (totalPages > 1) {
        _heroCarousel.timer = setInterval(() => {
            heroCarouselNext();
        }, 5000);
    }
}

function heroCarouselPrev() {
    const tp = _heroCarousel.totalPages;
    if (tp <= 1) return;
    if (_heroCarousel.switching) return;

    const scroll = document.getElementById('hero-scroll');
    if (!scroll) return;

    if (_heroCarousel.page === 0) {
        // Jump to clone page (last+1) instantly, then animate to real last page
        scroll.style.transition = 'none';
        const cloneOffset = tp * _heroCarousel.visibleCount * _heroCarousel.cardW;
        scroll.style.transform = `translateX(-${cloneOffset}px)`;
        scroll.offsetHeight; // force reflow
        _heroCarousel.page = tp - 1;
        scroll.style.transition = 'transform 0.6s cubic-bezier(0.45, 0, 0.15, 1)';
        const offset = _heroCarousel.page * _heroCarousel.visibleCount * _heroCarousel.cardW;
        scroll.style.transform = `translateX(-${offset}px)`;
    } else {
        _heroCarousel.page--;
        heroCarouselSlide();
    }
    updateHeroDots(_heroCarousel.page);
}

function heroCarouselNext() {
    const tp = _heroCarousel.totalPages;
    if (tp <= 1) return;
    if (_heroCarousel.switching) return;

    const scroll = document.getElementById('hero-scroll');
    if (!scroll) return;

    if (_heroCarousel.page >= tp - 1) {
        // Animate to clone page, then snap back to page 0
        scroll.style.transition = 'transform 0.6s cubic-bezier(0.45, 0, 0.15, 1)';
        const cloneOffset = tp * _heroCarousel.visibleCount * _heroCarousel.cardW;
        scroll.style.transform = `translateX(-${cloneOffset}px)`;
        _heroCarousel.switching = true;
        const onEnd = () => {
            scroll.removeEventListener('transitionend', onEnd);
            scroll.style.transition = 'none';
            scroll.style.transform = 'translateX(0)';
            scroll.offsetHeight; // force reflow
            _heroCarousel.switching = false;
        };
        scroll.addEventListener('transitionend', onEnd);
        _heroCarousel.page = 0;
    } else {
        _heroCarousel.page++;
        heroCarouselSlide();
    }
    updateHeroDots(_heroCarousel.page);
}

function heroCarouselGoTo(pageIdx) {
    if (pageIdx < 0 || pageIdx >= _heroCarousel.totalPages) return;
    _heroCarousel.page = pageIdx;
    heroCarouselSlide();
}

function heroCarouselSlide() {
    const scroll = document.getElementById('hero-scroll');
    if (!scroll) return;
    scroll.style.transition = 'transform 0.6s cubic-bezier(0.45, 0, 0.15, 1)';
    const offset = _heroCarousel.page * _heroCarousel.visibleCount * _heroCarousel.cardW;
    scroll.style.transform = `translateX(-${offset}px)`;
    updateHeroDots(_heroCarousel.page);
}

function updateHeroDots(activeIdx) {
    const dotsEl = document.getElementById('hero-dots');
    if (!dotsEl) return;
    const dots = dotsEl.querySelectorAll('.hero-dot');
    dots.forEach((d, i) => d.classList.toggle('active', i === (activeIdx ?? _heroCarousel.page)));
}

// === 内容编辑/删除/发布 ===
let _currentEditId = null;

// 确保预览弹窗 DOM 存在（旧缓存页面或动态场景下可能缺失，避免 innerHTML null 崩溃）
function _ensurePreviewModal() {
    let modal = document.getElementById('modal-preview');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.id = 'modal-preview';
        modal.setAttribute('onclick', "if(event.target===this)closeM('modal-preview')");
        modal.innerHTML = '<div class="modal" style="max-width:400px;max-height:88vh;padding:0;overflow:hidden;background:white;color:#333;display:flex;flex-direction:column" onclick="event.stopPropagation()"><div id="preview-body" style="overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch"><div class="spinner"></div></div></div>';
        document.body.appendChild(modal);
    }
    let body = document.getElementById('preview-body');
    if (!body) {
        body = document.createElement('div');
        body.id = 'preview-body';
        body.style.cssText = 'overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch';
        (modal.querySelector('.modal') || modal).appendChild(body);
    }
    return body;
}

async function previewContent(id) {
    try {
        // 优先用登录端点；未登录则降级到精选公开端点（首页所有用户可预览精选）
        let c;
        const tk = localStorage.getItem('hotai_token');
        if (tk) {
            try { c = await $get(`/contents/${id}`); }
            catch(e) {
                // 登录态过期/失败时，仍尝试公开预览
                if (/401|登录/.test(e.message || '')) {
                    const r = await fetch(API + `/preview/${id}`);
                    if (r.ok) c = await r.json();
                    else throw e;
                } else throw e;
            }
        } else {
            const r = await fetch(API + `/preview/${id}`);
            if (!r.ok) {
                const err = await r.json().catch(()=>({}));
                throw new Error(err.detail || '该内容未公开');
            }
            c = await r.json();
        }
        let mediaHtml = '';
        // 优先显示视频
        if (c.video_url) {
            const vp = c.video_url;
            let vurl;
            if (vp.startsWith('http')) {
                vurl = vp;
            } else {
                const vi = vp.indexOf('/generated-images/');
                vurl = vi >= 0 ? vp.substring(vi) : '/generated-images/' + vp.split('/').pop();
            }
            mediaHtml = `<video src="${vurl}" controls preload="metadata" style="width:100%;display:block;background:#000"></video>`;
        } else if (c.images && c.images.length) {
            mediaHtml = c.images.map(p => {
                const i = p.indexOf('/generated-images/');
                const u = i >= 0 ? p.substring(i) : '/generated-images/' + p.split('/').pop();
                return `<img src="${u}" style="width:100%;display:block;margin-bottom:2px" onerror="this.style.display='none'">`;
            }).join('');
        }
        let imgHtml = mediaHtml; // 兼容下面引用
        const tagsHtml = (c.tags || []).map(t => `<span style="color:#ff2e4d;font-size:14px;margin-right:8px">#${t}</span>`).join('');
        _ensurePreviewModal().innerHTML = `
            <!-- 顶部关闭条 -->
            <div style="position:sticky;top:0;z-index:10;background:white;padding:10px 16px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eee">
                <span style="font-size:13px;color:#666;font-weight:500">📱 帖子预览</span>
                <button onclick="closeM('modal-preview')" style="width:32px;height:32px;border-radius:50%;background:#f5f5f5;border:none;color:#666;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center">×</button>
            </div>
            <div style="background:#fafafa">
                ${imgHtml || '<div style="height:300px;display:flex;align-items:center;justify-content:center;background:#f0f0f0;color:#999">暂无媒体</div>'}
            </div>
            <div style="padding:16px;background:white">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
                    <div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,#ff6b35,#ff4d1a);display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:14px">H</div>
                    <div>
                        <div style="font-size:13px;font-weight:600;color:#333">HOT AI 账号</div>
                        <div style="font-size:11px;color:#999">${pName(c.platform)} · ${statusTxt(c.status)}</div>
                    </div>
                </div>
                <h3 style="font-size:17px;font-weight:700;color:#222;margin-bottom:10px;line-height:1.4">${c.title}</h3>
                <div style="font-size:14px;color:#555;line-height:1.7;white-space:pre-wrap;margin-bottom:12px">${c.body || ''}</div>
                <div style="line-height:2">${tagsHtml}</div>
                <div style="border-top:1px solid #eee;margin-top:14px;padding-top:14px;display:flex;justify-content:space-around;color:#888;font-size:13px">
                    <span>💬 评论</span>
                    <span>⭐ 收藏</span>
                    <span>❤️ 点赞</span>
                    <span>↗ 分享</span>
                </div>
            </div>
            <div style="padding:14px;background:#f9f9f9;border-top:1px solid #eee;display:flex;gap:8px;position:sticky;bottom:0">
                <button class="btn btn-outline" style="flex:1;color:#666;border-color:#ddd" onclick="closeM('modal-preview')">关闭</button>
                <button class="btn btn-primary" style="flex:1" onclick="closeM('modal-preview');realPublish(${c.id})">立即发布</button>
            </div>
        `;
        openM('modal-preview');
    } catch(e) { toast('预览失败: ' + e.message, 'err'); }
}

// === AI 画室 ===
let _studioMode = 'img2img'; // img2img | animate | txt2img
let _studioRefImages = [];    // 上传的参考图
let _studioResults = [];      // 生成结果
let _studioGenerating = false;

async function pgStudio(el) {
    el.innerHTML = `
    <div style="max-width:1100px;margin:0 auto">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px">
            <div style="width:40px;height:40px;border-radius:10px;background:linear-gradient(135deg,#ff6b35,#ff2e63);display:flex;align-items:center;justify-content:center;color:#fff;font-size:20px">🎨</div>
            <div>
                <h2 style="margin:0;font-size:22px">AI 画室</h2>
                <p style="margin:2px 0 0;font-size:13px;color:var(--text-muted)">上传参考图生成新图，或让静态图片动起来</p>
            </div>
        </div>

        <!-- 模式切换 -->
        <div style="display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap">
            <button class="btn studio-mode-btn active" data-mode="img2img" onclick="switchStudioMode('img2img')">🖼️ 图生图</button>
            <button class="btn studio-mode-btn" data-mode="animate" onclick="switchStudioMode('animate')">🎬 生成动图</button>
            <button class="btn studio-mode-btn" data-mode="txt2img" onclick="switchStudioMode('txt2img')">✏️ 文生图</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
            <!-- 左侧：输入面板 -->
            <div style="background:var(--bg-card);border-radius:12px;padding:20px;border:1px solid var(--border)">
                <!-- 参考图上传区域 -->
                <div id="studio-ref-section">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                        <label style="font-size:14px;font-weight:600">📷 参考图片</label>
                        <span style="font-size:11px;color:var(--text-muted)" id="studio-ref-count">0 / 9 张</span>
                    </div>
                    <div id="studio-ref-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px"></div>
                    <div style="display:flex;gap:8px">
                        <label class="btn btn-outline" style="font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:4px">
                            📁 上传图片
                            <input type="file" accept="image/*" multiple style="display:none" onchange="studioUploadRef(this.files)">
                        </label>
                        <button class="btn btn-outline" style="font-size:12px" onclick="studioPickFromLibrary()">📂 从素材库选</button>
                        <button class="btn btn-outline" style="font-size:12px;color:#e74c3c" onclick="_studioRefImages=[];renderStudioRefGrid()">🗑️ 清空</button>
                    </div>
                </div>

                <!-- 提示词 -->
                <div style="margin-top:16px">
                    <label style="font-size:14px;font-weight:600;display:block;margin-bottom:6px">
                        💬 创作指令 <span style="font-weight:400;color:var(--text-muted);font-size:12px" id="studio-prompt-hint">描述想要的画面变化</span>
                    </label>
                    <textarea id="studio-prompt" rows="3" placeholder="例：换成秋天的色调，加上落叶背景" style="width:100%;padding:10px;border:1px solid var(--border);border-radius:8px;font-size:13px;resize:vertical;background:var(--bg-input);color:var(--text-primary)"></textarea>
                </div>

                <!-- 负向提示词 -->
                <div style="margin-top:10px">
                    <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🚫 不想要的元素（可选）</label>
                    <input id="studio-neg-prompt" type="text" placeholder="如：模糊、变形、文字水印" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                </div>

                <!-- 模式提示 -->
                <div id="studio-mode-hint" style="margin-bottom:14px;padding:8px 12px;border-radius:8px;background:rgba(255,107,53,0.08);font-size:12px;line-height:1.6">
                    <span style="color:var(--text-muted)">当前：</span><b style="color:#ff6b35">图生图</b> · 参考图+提示词 → 新静态图片
                </div>

                <!-- 参数配置 -->
                <div style="margin-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:10px">
                    <div>
                        <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🤖 生图模型</label>
                        <select id="studio-image-model" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                            <optgroup label="⭐ 推荐（OG image-2）">
                                <option value="OG|image2_high" selected>OG 高清 (image2_high)</option>
                                <option value="OG|image2_medium">OG 标准 (image2_medium)</option>
                                <option value="OG|image2_low">OG 流畅 (image2_low)</option>
                            </optgroup>
                            <optgroup label="🎨 专业模型">
                                <option value="Hunyuan|3.0">混元 3.0</option>
                                <option value="Hunyuan|2.5">混元 2.5</option>
                                <option value="GG|image_3.0">GG 3.0 (image_3.0)</option>
                                <option value="GG|image_2.0">GG 2.0 (image_2.0)</option>
                                <option value="SI|5.0-lite">SI 5.0-lite</option>
                                <option value="SI|4.5">SI 4.5</option>
                                <option value="Qwen|image_2">通义万相 (image_2)</option>
                                <option value="Kling|yin">可灵艺术 (yin)</option>
                                <option value="Vidu|q2">Vidu q2</option>
                                <option value="Jimeng|4.0">即梦 4.0</option>
                                <option value="Jimeng|3.0pro">即梦 3.0 Pro</option>
                                <option value="MJ|v8.1">Midjourney v8.1</option>
                                <option value="MJ|v7">Midjourney v7</option>
                            </optgroup>
                        </select>
                    </div>
                    <div>
                        <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">📐 分辨率</label>
                        <select id="studio-resolution" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                            <option value="1024x1024" data-mode="img">1024 × 1024</option>
                            <option value="768x1024" data-mode="img">768 × 1024（竖版）</option>
                            <option value="1024x768" data-mode="img">1024 × 768（横版）</option>
                            <option value="512x512" data-mode="img">512 × 512</option>
                            <option value="1080p" data-mode="video">1080p（高清）</option>
                            <option value="720p" data-mode="video" selected>720p（标准）</option>
                            <option value="480p" data-mode="video">480p（流畅）</option>
                        </select>
                    </div>
                    <div id="studio-image-count-row">
                        <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🔢 生成数量</label>
                        <select id="studio-image-count" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                            <option value="1" selected>1 张</option>
                            <option value="2">2 张</option>
                            <option value="3">3 张</option>
                            <option value="4">4 张</option>
                        </select>
                    </div>
                    <div id="studio-gif-quality-row" style="display:none">
                        <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🎞️ GIF 画质</label>
                        <select id="studio-gif-quality" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                            <option value="960">高清（宽度960 · 帧率10）</option>
                            <option value="640" selected>标准（宽度640 · 帧率8）</option>
                            <option value="480">流畅（宽度480 · 帧率8）</option>
                        </select>
                    </div>
                    <div>
                        <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🎬 视频模型（生成动图用）</label>
                        <select id="studio-video-model" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                            <option value="Kling|3.0" selected>可灵 3.0</option>
                            <option value="Kling|3.0-turbo">可灵 3.0-turbo</option>
                            <option value="VS|2.0">🔊 VS 2.0</option>
                            <option value="VS|2.0-fast">🔊 VS 2.0-fast</option>
                            <option value="Vidu|q3-pro">Vidu q3-pro</option>
                            <option value="Hailuo|2.3">海螺 2.3</option>
                            <option value="GV|3.1">GV 3.1</option>
                            <option value="Hunyuan|1.5">混元 1.5</option>
                        </select>
                    </div>
                    <div>
                        <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">⏱️ 视频时长</label>
                        <select id="studio-duration" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-input);color:var(--text-primary)">
                            <option value="5" selected>5 秒</option>
                            <option value="3">3 秒</option>
                            <option value="8">8 秒</option>
                            <option value="10">10 秒</option>
                        </select>
                    </div>
                </div>

                <!-- 生成按钮 -->
                <div style="margin-top:20px">
                    <button id="studio-gen-btn" class="btn btn-primary" style="width:100%;padding:12px;font-size:15px;font-weight:600;border-radius:10px;background:linear-gradient(135deg,#ff6b35,#ff2e63);border:none" onclick="studioGenerate()">
                        🚀 开始生成
                    </button>
                </div>
            </div>

            <!-- 右侧：结果面板 -->
            <div style="background:var(--bg-card);border-radius:12px;padding:20px;border:1px solid var(--border)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                    <label style="font-size:14px;font-weight:600">🖼️ 生成结果 <span style="font-weight:400;color:var(--text-muted);font-size:11px">· 自动存素材</span></label>
                    <button class="btn btn-outline" style="font-size:11px" onclick="_studioResults=[];renderStudioResults()">清空结果</button>
                </div>
                <div id="studio-results" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                    <div style="text-align:center;padding:40px 20px;color:var(--text-muted);font-size:13px">
                        <div style="font-size:36px;margin-bottom:8px">🎨</div>
                        在左侧上传参考图并输入指令<br>点击「开始生成」查看结果
                    </div>
                </div>
            </div>
        </div>
    </div>
    <style>
        .studio-mode-btn { padding:10px 20px;border-radius:10px;font-size:14px;border:2px solid var(--border);background:var(--bg-input);color:var(--text-muted);cursor:pointer;transition:all .2s;font-weight:500 }
        .studio-mode-btn:hover { border-color:var(--accent);color:var(--text-primary);transform:translateY(-1px) }
        .studio-mode-btn.active { background:linear-gradient(135deg,#ff6b35,#ff2e63);color:#fff;border-color:transparent;font-weight:700;box-shadow:0 2px 8px rgba(255,46,99,.3);transform:translateY(-1px) }
        .studio-ref-thumb { position:relative;aspect-ratio:1;border-radius:8px;overflow:hidden;border:2px solid transparent;cursor:pointer;transition:border-color .2s }
        .studio-ref-thumb:hover { border-color:var(--accent) }
        .studio-ref-thumb img { width:100%;height:100%;object-fit:cover }
        .studio-ref-thumb .del-btn { position:absolute;top:4px;right:4px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,0.7);color:#fff;border:none;cursor:pointer;font-size:11px;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .2s }
        .studio-ref-thumb:hover .del-btn { opacity:1 }
        .studio-result-card { border-radius:10px;overflow:hidden;border:1px solid var(--border);background:var(--bg-input) }
        .studio-result-card img, .studio-result-card video { width:100%;display:block }
        .studio-result-actions { padding:8px 10px;display:flex;gap:6px;flex-wrap:wrap }
        .studio-result-actions .btn { font-size:11px;padding:4px 10px;border-radius:6px }
        @media (max-width:768px) { .studio-grid { grid-template-columns:1fr !important } }
    </style>`;
    renderStudioRefGrid();
    renderStudioResults();
    switchStudioMode(_studioMode);
}

function switchStudioMode(mode) {
    _studioMode = mode;
    document.querySelectorAll('.studio-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    const refSection = document.getElementById('studio-ref-section');
    const promptHint = document.getElementById('studio-prompt-hint');
    const promptInput = document.getElementById('studio-prompt');
    const genBtn = document.getElementById('studio-gen-btn');
    const imageModelRow = document.getElementById('studio-image-model')?.closest('div');
    const resolutionRow = document.getElementById('studio-resolution')?.closest('div');
    const videoModelRow = document.getElementById('studio-video-model')?.closest('div');
    const durationRow = document.getElementById('studio-duration')?.closest('div');
    const negSection = document.getElementById('studio-neg-prompt')?.closest('div');
    const modeHint = document.getElementById('studio-mode-hint');
    const imageCountRow = document.getElementById('studio-image-count-row');

    if (mode === 'img2img') {
        if (refSection) refSection.style.display = '';
        if (promptHint) promptHint.textContent = '描述想要的画面变化';
        if (promptInput) promptInput.placeholder = '例：换成秋天的色调，加上落叶背景';
        if (genBtn) genBtn.innerHTML = '🖼️ 图生图 — 生成新图片';
        if (imageModelRow) imageModelRow.style.display = '';
        if (resolutionRow) {
            resolutionRow.style.display = '';
            const sel = document.getElementById('studio-resolution');
            if (sel) {
                sel.innerHTML = '<option value="1024x1024">1024 × 1024</option><option value="768x1024">768 × 1024（竖版）</option><option value="1024x768">1024 × 768（横版）</option><option value="512x512">512 × 512</option>';
            }
            const label = resolutionRow.querySelector('label');
            if (label) label.textContent = '📐 分辨率';
        }
        if (videoModelRow) videoModelRow.style.display = 'none';
        if (durationRow) durationRow.style.display = 'none';
        // 隐藏 GIF 画质行
        const gifQualityRow = document.getElementById('studio-gif-quality-row');
        if (gifQualityRow) gifQualityRow.style.display = 'none';
        if (negSection) negSection.style.display = '';
        if (imageCountRow) imageCountRow.style.display = '';
        if (modeHint) modeHint.innerHTML = '<span style="color:var(--text-muted)">当前：</span><b style="color:#ff6b35">图生图</b> · 参考图+提示词 → 新静态图片';
    } else if (mode === 'animate') {
        if (refSection) refSection.style.display = '';
        if (promptHint) promptHint.textContent = '描述动态效果（可选，留空用默认）';
        if (promptInput) promptInput.placeholder = '例：微风拂面，头发轻摇，光影缓缓流动';
        if (genBtn) genBtn.innerHTML = '🎬 生成动图 — AI 让图片动起来';
        if (imageModelRow) imageModelRow.style.display = 'none';
        // 动图模式：切换分辨率为视频分辨率选项
        if (resolutionRow) {
            resolutionRow.style.display = '';
            const sel = document.getElementById('studio-resolution');
            if (sel) {
                sel.innerHTML = '<option value="1080p">1080p（高清推荐）</option><option value="720p" selected>720p（标准）</option><option value="480p">480p（流畅省流量）</option><option value="2k">2K</option><option value="4k">4K（超清）</option>';
            }
            const label = resolutionRow.querySelector('label');
            if (label) label.textContent = '📐 视频分辨率';
        }
        if (videoModelRow) videoModelRow.style.display = '';
        if (durationRow) durationRow.style.display = '';
        // 显示 GIF 画质行
        const gifQualityRow = document.getElementById('studio-gif-quality-row');
        if (gifQualityRow) gifQualityRow.style.display = '';
        if (negSection) negSection.style.display = 'none';
        if (imageCountRow) imageCountRow.style.display = 'none';
        if (modeHint) modeHint.innerHTML = '<span style="color:var(--text-muted)">当前：</span><b style="color:#ff2e63">生成动图</b> · 参考图 → 动态GIF（约1-5分钟）';
    } else {
        if (refSection) refSection.style.display = 'none';
        if (promptHint) promptHint.textContent = '描述想要的画面';
        if (promptInput) promptInput.placeholder = '例：一只戴着围巾的橘猫坐在秋天的枫树下';
        if (genBtn) genBtn.innerHTML = '✏️ 文生图 — 开始创作';
        if (imageModelRow) imageModelRow.style.display = '';
        if (resolutionRow) {
            resolutionRow.style.display = '';
            const sel = document.getElementById('studio-resolution');
            if (sel) {
                sel.innerHTML = '<option value="1024x1024">1024 × 1024</option><option value="768x1024">768 × 1024（竖版）</option><option value="1024x768">1024 × 768（横版）</option><option value="512x512">512 × 512</option>';
            }
            const label = resolutionRow.querySelector('label');
            if (label) label.textContent = '📐 分辨率';
        }
        if (videoModelRow) videoModelRow.style.display = 'none';
        if (durationRow) durationRow.style.display = 'none';
        // 隐藏 GIF 画质行
        const gifQualityRow = document.getElementById('studio-gif-quality-row');
        if (gifQualityRow) gifQualityRow.style.display = 'none';
        if (negSection) negSection.style.display = '';
        if (imageCountRow) imageCountRow.style.display = '';
        if (modeHint) modeHint.innerHTML = '<span style="color:var(--text-muted)">当前：</span><b style="color:#8b5cf6">文生图</b> · 纯文字描述 → 静态图片';
    }
}

async function studioUploadRef(files) {
    if (!files || !files.length) return;
    const batch = [...files].slice(0, 9 - _studioRefImages.length);
    if (!batch.length) { toast('最多9张参考图', 'info'); return; }
    toast(`上传 ${batch.length} 张图片…`, 'info');
    // 并行上传
    const results = await Promise.allSettled(batch.map(async f => {
        const fd = new FormData();
        fd.append('file', f);
        const r = await fetch('/api/social/media/upload', { method: 'POST', headers: _authHeaders(), body: fd });
        if (!r.ok) throw new Error('上传失败');
        const j = await r.json();
        return j.remote_url || j.url || j.file_path;
    }));
    let ok = 0;
    for (const r of results) {
        if (r.status === 'fulfilled' && r.value && _studioRefImages.length < 9) {
            _studioRefImages.push(r.value);
            ok++;
        }
    }
    renderStudioRefGrid();
    if (ok) toast(`成功上传 ${ok} 张`, 'ok');
    if (ok < batch.length) toast(`${batch.length - ok} 张上传失败`, 'err');
}

async function studioPickFromLibrary() {
    // 多选模式：点击选中/取消，底部确认按钮批量添加
    try {
        const items = await $get('/media?type=image&_limit=40');
        if (!items || !items.length) { toast('素材库暂无图片', 'info'); return; }
        const selected = new Set();   // 存储选中索引
        const modal = document.createElement('div');
        modal.id = 'studio-lib-modal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:99991;display:flex;align-items:center;justify-content:center;padding:20px';
        const urls = items.map(it => it.remote_url || it.file_path || it.url || '');
        const displayUrls = items.map(it => it.file_path || it.url || '');
        modal.innerHTML = `<div style="background:var(--bg-card);border-radius:12px;max-width:640px;width:100%;max-height:80vh;display:flex;flex-direction:column;overflow:hidden">
            <div style="padding:14px 16px 10px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--border)">
                <h3 style="margin:0;font-size:16px;flex:1">📂 从素材库选择</h3>
                <span id="studio-lib-count" style="font-size:12px;color:var(--text-muted)">已选 0 张</span>
                <button class="btn btn-outline" style="font-size:12px;padding:4px 10px" onclick="this.closest('[id=studio-lib-modal]').remove()">取消</button>
            </div>
            <div style="overflow-y:auto;padding:12px;flex:1">
                <div id="studio-lib-grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px">${items.map((it, idx) => {
                    return `<div class="studio-lib-item" data-idx="${idx}" style="cursor:pointer;border-radius:6px;overflow:hidden;border:2px solid transparent;aspect-ratio:1;position:relative;transition:all .15s" onclick="studioToggleLibItem(${idx})">
                        <img src="${displayUrls[idx]}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">
                        <div class="studio-lib-check" style="position:absolute;inset:0;background:rgba(0,0,0,0);display:flex;align-items:center;justify-content:center;transition:all .15s"><span style="display:none;width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;font-size:12px;line-height:22px;text-align:center">✓</span></div>
                    </div>`;
                }).join('')}</div>
            </div>
            <div style="padding:10px 16px;border-top:1px solid var(--border)">
                <button id="studio-lib-confirm" class="btn" style="width:100%;opacity:0.5;pointer-events:none" onclick="studioConfirmLibPick()">✅ 确认添加选中图片</button>
            </div>
        </div>`;
        document.body.appendChild(modal);
        // 把 urls 存到全局临时变量
        window._studioLibUrls = urls;
        window._studioLibSelected = selected;
    } catch(e) { toast('加载素材库失败', 'err'); }
}

function studioToggleLibItem(idx) {
    const selected = window._studioLibSelected;
    if (!selected) return;
    if (selected.has(idx)) { selected.delete(idx); } else { selected.add(idx); }
    // 更新选中状态的视觉
    document.querySelectorAll('.studio-lib-item').forEach(el => {
        const i = parseInt(el.dataset.idx);
        const check = el.querySelector('.studio-lib-check');
        const span = check?.querySelector('span');
        if (selected.has(i)) {
            el.style.borderColor = 'var(--accent)';
            check.style.background = 'rgba(255,107,53,0.15)';
            if (span) span.style.display = '';
        } else {
            el.style.borderColor = 'transparent';
            check.style.background = 'rgba(0,0,0,0)';
            if (span) span.style.display = 'none';
        }
    });
    const countEl = document.getElementById('studio-lib-count');
    if (countEl) countEl.textContent = `已选 ${selected.size} 张`;
    const confirmBtn = document.getElementById('studio-lib-confirm');
    if (confirmBtn) {
        confirmBtn.style.opacity = selected.size ? '1' : '0.5';
        confirmBtn.style.pointerEvents = selected.size ? '' : 'none';
    }
}

function studioConfirmLibPick() {
    const selected = window._studioLibSelected;
    const urls = window._studioLibUrls;
    if (!selected || !urls) return;
    let added = 0;
    for (const idx of selected) {
        if (_studioRefImages.length >= 9) break;
        const url = urls[idx];
        if (url && !_studioRefImages.includes(url)) {
            _studioRefImages.push(url);
            added++;
        }
    }
    renderStudioRefGrid();
    // 关闭弹窗
    const modal = document.getElementById('studio-lib-modal');
    if (modal) modal.remove();
    window._studioLibUrls = null;
    window._studioLibSelected = null;
    if (added) toast(`已添加 ${added} 张参考图`, 'ok');
}

function studioAddRef(url) {
    if (_studioRefImages.length < 9 && !_studioRefImages.includes(url)) {
        _studioRefImages.push(url);
        renderStudioRefGrid();
    }
}

function renderStudioRefGrid() {
    const grid = document.getElementById('studio-ref-grid');
    const count = document.getElementById('studio-ref-count');
    if (!grid) return;
    grid.innerHTML = _studioRefImages.map((url, i) => `
        <div class="studio-ref-thumb">
            <img src="${url}" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22><text y=%2228%22 font-size=%2212%22>404</text></svg>'">
            <button class="del-btn" onclick="event.stopPropagation();_studioRefImages.splice(${i},1);renderStudioRefGrid()">×</button>
        </div>
    `).join('');
    if (count) count.textContent = `${_studioRefImages.length} / 9 张`;
}

async function studioGenerate() {
    if (_studioGenerating) return;
    const prompt = document.getElementById('studio-prompt')?.value?.trim();
    const negPrompt = document.getElementById('studio-neg-prompt')?.value?.trim();

    if (_studioMode !== 'txt2img' && !_studioRefImages.length) {
        toast('请先上传参考图片', 'err'); return;
    }
    if (!prompt && _studioMode !== 'animate') {
        toast('请输入创作指令', 'err'); return;
    }

    // 智能检测：用户在图生图/文生图模式下输入了"动图"相关关键词 → 自动切换到 animate 模式
    if (_studioMode !== 'animate' && prompt) {
        const animateKeywords = /动图|动起来|gif|GIF|动画|动态|视频|video|animate|motion|让.*动|动效|微动/;
        if (animateKeywords.test(prompt)) {
            if (confirm('🔍 检测到你的提示词包含"动图"相关内容，当前是图生图模式（只能生成静态图片）。\n\n是否切换到「生成动图」模式？')) {
                document.getElementById('studio-prompt').value = prompt;
                switchStudioMode('animate');
                // 不 return，继续走 animate 逻辑
            }
        }
    }

    // 在 animate 模式下再次确认有参考图
    if (_studioMode === 'animate' && !_studioRefImages.length) {
        toast('生成动图需要上传参考图片', 'err'); return;
    }

    _studioGenerating = true;
    const btn = document.getElementById('studio-gen-btn');
    if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; btn.innerHTML = '⏳ 生成中…'; }

    try {
        if (_studioMode === 'animate') {
            // 每张参考图各自生成一个动图
            const videoModelVal = document.getElementById('studio-video-model')?.value || 'Kling|3.0';
            const [vModelName, vModelVersion] = videoModelVal.split('|');
            const duration = parseInt(document.getElementById('studio-duration')?.value || '5');
            const videoResolution = document.getElementById('studio-resolution')?.value || '720p';
            const gifWidth = parseInt(document.getElementById('studio-gif-quality')?.value || '640');
            // 根据宽度自动适配帧率和质量
            const gifFps = gifWidth >= 960 ? 10 : 8;
            const gifQ = gifWidth >= 960 ? 85 : (gifWidth >= 640 ? 80 : 70);
            let generated = 0;
            const totalExpected = _studioRefImages.length;
            const startTime = Date.now();
            for (const refUrl of _studioRefImages) {
                try {
                    const elapsed = Math.round((Date.now() - startTime) / 1000);
                    const estLeft = generated > 0 ? `，已用时${elapsed}s` : '';
                    addStudioResult({type: 'loading', label: `🎬 AI 正在让图片动起来… (${++generated}/${totalExpected}) 预计1-5分钟${estLeft}`});
                    console.log('[studio] animate request:', {image_url: refUrl, model_name: vModelName, model_version: vModelVersion, resolution: videoResolution, gif_width: gifWidth});
                    const r = await $post('/edit/image-animate', {
                        image_url: refUrl,
                        prompt: prompt || undefined,
                        model_name: vModelName,
                        model_version: vModelVersion,
                        duration: duration,
                        resolution: videoResolution,
                        format: 'gif',
                        gif_fps: gifFps,
                        gif_width: gifWidth,
                        gif_quality: gifQ
                    }, { timeout: 420000 });
                    console.log('[studio] animate response:', r);
                    if (r.status !== 'success') throw new Error(r.message || r.detail || '生成失败');
                    const item = {type: 'gif', url: r.url, format: r.format, size: r.size, model: `${vModelName}/${vModelVersion}`};
                    addStudioResult(item);
                    studioAutoSave(r.url, item);
                } catch(e) {
                    console.error('[studio] animate error:', e);
                    addStudioResult({type: 'error', label: '动图生成失败：' + e.message});
                }
            }
        } else if (_studioMode === 'img2img') {
            // 图生图：每张参考图 × 生成数量 → 并发生成多张新图
            const imageModelVal = document.getElementById('studio-image-model')?.value || 'OG|image2_high';
            const [iModelName, iModelVersion] = imageModelVal.split('|');
            const resolution = document.getElementById('studio-resolution')?.value || '1024x1024';
            const imageCount = parseInt(document.getElementById('studio-image-count')?.value || '1');
            const totalTasks = _studioRefImages.length * imageCount;
            let generated = 0;
            // 构建所有任务（参考图 × 数量）
            const tasks = [];
            for (const refUrl of _studioRefImages) {
                for (let i = 0; i < imageCount; i++) {
                    tasks.push(refUrl);
                }
            }
            addStudioResult({type: 'loading', label: `生成中… (0/${totalTasks})`});
            await Promise.all(tasks.map(async (refUrl) => {
                try {
                    const r = await $post('/aigc/image', {
                        prompt: prompt,
                        model_name: iModelName,
                        model_version: iModelVersion,
                        negative_prompt: negPrompt || undefined,
                        resolution: resolution,
                        image_urls: [refUrl],
                        enhance_prompt: 'true'
                    }, { timeout: 180000 });
                    if (r.status === 'success' && r.url) {
                        const item = {type: 'image', url: r.url, model: r.model};
                        addStudioResult(item);
                        studioAutoSave(r.url, item);
                    } else if (r.status === 'submitted' && r.task_id) {
                        const finalUrl = await pollStudioImage(r.task_id);
                        const item = {type: 'image', url: finalUrl, model: r.model};
                        addStudioResult(item);
                        studioAutoSave(finalUrl, item);
                    } else {
                        throw new Error(r.message || '生成失败');
                    }
                } catch(e) {
                    addStudioResult({type: 'error', label: e.message});
                } finally {
                    generated++;
                    updateStudioLoadingProgress(generated, totalTasks);
                }
            }));
        } else {
            // 文生图：按生成数量并发生成多张
            const imageModelVal = document.getElementById('studio-image-model')?.value || 'OG|image2_high';
            const [iModelName, iModelVersion] = imageModelVal.split('|');
            const resolution = document.getElementById('studio-resolution')?.value || '1024x1024';
            const imageCount = parseInt(document.getElementById('studio-image-count')?.value || '1');
            addStudioResult({type: 'loading', label: `AI 正在创作… (0/${imageCount})`});
            await Promise.all(Array.from({length: imageCount}, async (_, i) => {
                try {
                    const r = await $post('/aigc/image', {
                        prompt: prompt,
                        model_name: iModelName,
                        model_version: iModelVersion,
                        negative_prompt: negPrompt || undefined,
                        resolution: resolution,
                        enhance_prompt: 'true'
                    }, { timeout: 180000 });
                    if (r.status === 'success' && r.url) {
                        const item = {type: 'image', url: r.url, model: r.model};
                        addStudioResult(item);
                        studioAutoSave(r.url, item);
                    } else if (r.status === 'submitted' && r.task_id) {
                        const finalUrl = await pollStudioImage(r.task_id);
                        const item = {type: 'image', url: finalUrl, model: r.model};
                        addStudioResult(item);
                        studioAutoSave(finalUrl, item);
                    } else {
                        throw new Error(r.message || '生成失败');
                    }
                } catch(e) {
                    addStudioResult({type: 'error', label: e.message});
                } finally {
                    updateStudioLoadingProgress(i + 1, imageCount);
                }
            }));
        }
    } finally {
        _studioGenerating = false;
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; switchStudioMode(_studioMode); }
    }
}

async function pollStudioImage(taskId, maxTries) {
    const tries = maxTries || 100;  // 默认 100 次 × 3s = 5 分钟
    for (let i = 0; i < tries; i++) {
        await new Promise(r => setTimeout(r, 3000));
        try {
            const s = await $get(`/aigc/image/status?task_id=${taskId}`);
            if (s.status === 'success' || s.status === 'FINISH') return s.url || s.result_url;
            if (s.status === 'failed' || s.status === 'FAIL' || s.status === 'error') throw new Error('图片生成失败');
        } catch(e) { if (e.message.includes('生成失败')) throw e; }
    }
    throw new Error('图片生成超时');
}

function addStudioResult(item) {
    // 替换最后一个 loading 项，或追加
    if (item.type !== 'loading') {
        const last = _studioResults[_studioResults.length - 1];
        if (last && last.type === 'loading') {
            _studioResults[_studioResults.length - 1] = item;
        } else {
            _studioResults.push(item);
        }
    } else {
        _studioResults.push(item);
    }
    renderStudioResults();
}

// 更新 loading 进度（多张并发生成时实时刷新计数）
function updateStudioLoadingProgress(done, total) {
    const loadingItems = _studioResults.filter(r => r.type === 'loading');
    if (loadingItems.length > 0) {
        loadingItems[0].label = `生成中… (${done}/${total})`;
        renderStudioResults();
    }
}

function renderStudioResults() {
    const el = document.getElementById('studio-results');
    if (!el) return;
    if (!_studioResults.length) {
        el.innerHTML = '<div style="text-align:center;padding:30px 15px;color:var(--text-muted);font-size:12px;grid-column:1/-1"><div style="font-size:32px;margin-bottom:6px">🎨</div>上传参考图并输入指令<br>点击「开始生成」</div>';
        return;
    }
    el.innerHTML = _studioResults.map((r, i) => {
        if (r.type === 'loading') {
            return `<div class="studio-result-card" style="padding:16px;text-align:center"><div class="spinner" style="margin:0 auto 6px;width:20px;height:20px;border-width:2px"></div><div style="font-size:11px;color:var(--text-muted);line-height:1.4">${escapeHtml(r.label || '生成中…')}</div></div>`;
        }
        if (r.type === 'error') {
            return `<div class="studio-result-card" style="padding:10px;text-align:center;color:#e74c3c;font-size:11px;line-height:1.4">❌ ${escapeHtml(r.label || '生成失败')}</div>`;
        }
        if (r.type === 'image') {
            return `<div class="studio-result-card">
                <img src="${r.url}" style="width:100%;display:block" loading="lazy" onerror="this.style.display='none'">
                <div class="studio-result-actions" style="padding:4px 6px;gap:4px">
                    <button class="btn btn-outline" style="font-size:10px;padding:2px 6px" onclick="studioDownload('${r.url}')">📥</button>
                    <button class="btn btn-outline" style="font-size:10px;padding:2px 6px" onclick="studioAddRef('${r.url}');toast('已添加为参考图','ok')">📌</button>
                    <button class="btn btn-outline" style="font-size:10px;padding:2px 6px;${r.saved?'opacity:0.5':''}" onclick="studioSaveToMedia('${r.url}',this)">${r.saved?'💼':'💾'}</button>
                </div>
            </div>`;
        }
        if (r.type === 'gif') {
            const gifId = 'studio-gif-' + i;
            return `<div class="studio-result-card">
                <div style="position:relative">
                    <img id="${gifId}" src="${r.url}" style="width:100%;display:block;image-rendering:auto" loading="lazy" onerror="this.style.display='none'">
                    <span style="position:absolute;top:3px;right:3px;background:rgba(0,0,0,0.7);color:#fff;font-size:9px;padding:1px 4px;border-radius:3px">🎬GIF</span>
                </div>
                <div style="padding:2px 6px;font-size:10px;color:var(--text-muted);display:flex;align-items:center;gap:4px">
                    ${r.size ? `${(r.size/1024).toFixed(0)}KB` : 'GIF'}
                    <button style="margin-left:auto;font-size:9px;color:var(--accent);background:none;border:none;cursor:pointer;padding:0" onclick="(function(){var img=document.getElementById('${gifId}');var src=img.src;img.src='';setTimeout(function(){img.src=src+'?t='+Date.now()},50)})()">🔄</button>
                </div>
                <div class="studio-result-actions" style="padding:4px 6px;gap:4px">
                    <button class="btn btn-outline" style="font-size:10px;padding:2px 6px" onclick="studioDownload('${r.url}')">📥</button>
                    <button class="btn btn-outline" style="font-size:10px;padding:2px 6px;${r.saved?'opacity:0.5':''}" onclick="studioSaveToMedia('${r.url}',this)">${r.saved?'💼':'💾'}</button>
                </div>
            </div>`;
        }
        return '';
    }).join('');
}

async function studioDownload(url) {
    try {
        const a = document.createElement('a');
        a.href = url;
        a.download = url.split('/').pop() || 'image.png';
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        a.remove();
    } catch(e) { toast('下载失败', 'err'); }
}

async function studioSaveToMedia(url, btn) {
    // 尝试从结果列表匹配模型名称
    const _match = _studioResults.find(r => r.url === url);
    const _modelTag = _match?.model ? `(${_match.model})` : '';
    const _typeLabel = _match?.type === 'gif' ? 'AI画室动图' : _match?.type === 'video' ? 'AI画室视频' : 'AI画室图片';
    try {
        await $post('/media/save-url', { url, title: `${_typeLabel}${_modelTag}`, category: 'studio' });
        toast('已保存到素材库 ✓', 'ok');
        if (btn) btn.style.opacity = '0.5';
    } catch(e) { toast('保存失败：' + e.message, 'err'); }
}

// 自动保存到素材库（静默，不弹提示）— title 带入模型名称
function studioAutoSave(url, resultItem) {
    const _modelTag = resultItem?.model ? `(${resultItem.model})` : '';
    const _typeLabel = resultItem?.type === 'gif' ? 'AI画室动图' : resultItem?.type === 'video' ? 'AI画室视频' : 'AI画室图片';
    $post('/media/save-url', { url, title: `${_typeLabel}${_modelTag}`, category: 'studio' })
        .then(() => {
            resultItem.saved = true;
            // 只更新状态，不重新渲染整个列表（避免闪烁）
            const idx = _studioResults.indexOf(resultItem);
            if (idx >= 0) {
                const card = document.querySelectorAll('.studio-result-card')[_studioResults.filter(r => r.type !== 'loading').indexOf(resultItem)];
                if (card) {
                    const saveBtn = card.querySelectorAll('.btn-outline');
                    saveBtn.forEach(b => { if (b.textContent.includes('💾')) { b.textContent = '💼'; b.style.opacity = '0.5'; } });
                }
            }
            console.log('[studio] auto-saved to media library:', url);
        })
        .catch(e => console.warn('[studio] auto-save failed:', e.message));
}

// === 媒体二次剪辑工具 ===
async function openMediaEditor(id) {
    try {
        const c = await $get(`/contents/${id}`);
        const hasVideo = !!c.video_url;
        const images = c.images || [];

        const modal = document.createElement('div');
        modal.id = 'media-editor-modal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
        modal.innerHTML = `
        <div style="background:var(--bg-card);border-radius:14px;max-width:920px;width:100%;max-height:92vh;overflow:auto;padding:20px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
                <h3 style="margin:0">✂️ 二次剪辑 — ${escapeHtml(c.title || '内容')}</h3>
                <button onclick="closeMediaEditor()" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--text-muted)">×</button>
            </div>

            <div style="display:flex;gap:10px;border-bottom:1px solid var(--border);margin-bottom:14px">
                ${images.length ? '<button class="med-tab active" onclick="switchMedTab(\'image\')">🖼️ 图片</button>' : ''}
                ${hasVideo ? `<button class="med-tab ${images.length?'':'active'}" onclick="switchMedTab('video')">🎬 视频</button>` : ''}
            </div>

            ${images.length ? `
            <div id="med-image-pane" style="display:${images.length?'block':'none'}">
                <div style="margin-bottom:10px">
                    <label style="font-size:12px;color:var(--text-muted)">选择图片</label>
                    <select id="med-img-pick" onchange="updateMedPreview()" style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;margin-top:4px">
                        ${images.map((p,i) => `<option value="${i}">第 ${i+1} 张 — ${p.split('/').pop()}</option>`).join('')}
                    </select>
                </div>
                <div style="display:grid;grid-template-columns:1fr 280px;gap:14px">
                    <div>
                        <img id="med-img-preview" src="${images[0]}" style="width:100%;border-radius:8px;background:#222">
                    </div>
                    <div style="font-size:12px">
                        <div style="margin-bottom:8px"><b>滤镜</b>
                            <select id="med-filter" style="width:100%;padding:4px;margin-top:3px">
                                <option value="">无</option>
                                <option value="grayscale">黑白</option>
                                <option value="sepia">复古</option>
                                <option value="blur">模糊</option>
                                <option value="sharpen">锐化</option>
                                <option value="vivid">鲜艳</option>
                            </select>
                        </div>
                        <div style="margin-bottom:8px"><b>旋转</b>
                            <select id="med-rotate" style="width:100%;padding:4px;margin-top:3px">
                                <option value="0">不旋转</option>
                                <option value="90">90°</option>
                                <option value="180">180°</option>
                                <option value="270">270°</option>
                            </select>
                        </div>
                        <div style="margin-bottom:8px"><b>翻转</b>
                            <select id="med-flip" style="width:100%;padding:4px;margin-top:3px">
                                <option value="">不翻转</option>
                                <option value="h">水平</option>
                                <option value="v">垂直</option>
                            </select>
                        </div>
                        <div style="margin-bottom:8px"><b>亮度 <span id="med-bright-v">1.0</span></b>
                            <input type="range" id="med-brightness" min="0.3" max="1.7" step="0.05" value="1.0" style="width:100%" oninput="document.getElementById('med-bright-v').textContent=this.value">
                        </div>
                        <div style="margin-bottom:8px"><b>对比度 <span id="med-contrast-v">1.0</span></b>
                            <input type="range" id="med-contrast" min="0.3" max="1.7" step="0.05" value="1.0" style="width:100%" oninput="document.getElementById('med-contrast-v').textContent=this.value">
                        </div>
                        <div style="margin-bottom:8px"><b>饱和度 <span id="med-sat-v">1.0</span></b>
                            <input type="range" id="med-saturation" min="0" max="2" step="0.05" value="1.0" style="width:100%" oninput="document.getElementById('med-sat-v').textContent=this.value">
                        </div>
                        <div style="margin-bottom:8px"><b>水印文字</b>
                            <input id="med-watermark" type="text" placeholder="可选" style="width:100%;padding:4px;border:1px solid var(--border);border-radius:4px;margin-top:3px">
                            <select id="med-wm-pos" style="width:100%;padding:4px;margin-top:3px">
                                <option value="br">右下</option><option value="bl">左下</option>
                                <option value="tr">右上</option><option value="tl">左上</option>
                                <option value="center">居中</option>
                            </select>
                        </div>
                        <button class="btn btn-primary" style="width:100%" onclick="applyImageEdit(${id})">应用并保存</button>
                        ${images.length >= 2 ? `
                        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
                            <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">🎬 动图生成</div>
                            <button class="btn btn-outline" style="width:100%;margin-bottom:6px;font-size:12px" onclick="makeCarouselGif(${id})">🔄 轮播动图（秒级生成）</button>
                            <button class="btn btn-outline" style="width:100%;font-size:12px" onclick="makeAnimateGif(${id})">✨ 让图片动起来（AI 1-5分钟）</button>
                        </div>` : `
                        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
                            <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">🎬 动图生成</div>
                            <button class="btn btn-outline" style="width:100%;font-size:12px" onclick="makeAnimateGif(${id})">✨ 让图片动起来（AI 1-5分钟）</button>
                        </div>`}
                    </div>
                </div>
            </div>` : ''}

            ${hasVideo ? `
            <div id="med-video-pane" style="display:${images.length?'none':'block'}">
                <div style="display:grid;grid-template-columns:1fr 280px;gap:14px">
                    <div>
                        <video id="med-vid-preview" src="${c.video_url}" controls style="width:100%;border-radius:8px;background:#000"></video>
                    </div>
                    <div style="font-size:12px">
                        <div style="margin-bottom:8px"><b>剪辑起止（秒）</b>
                            <div style="display:flex;gap:4px;margin-top:3px">
                                <input id="med-trim-start" type="number" placeholder="开始" min="0" step="0.1" style="flex:1;padding:4px;border:1px solid var(--border);border-radius:4px">
                                <input id="med-trim-end" type="number" placeholder="结束" min="0" step="0.1" style="flex:1;padding:4px;border:1px solid var(--border);border-radius:4px">
                            </div>
                        </div>
                        <div style="margin-bottom:8px"><b>速率</b>
                            <select id="med-speed" style="width:100%;padding:4px;margin-top:3px">
                                <option value="1.0">原速</option>
                                <option value="0.5">0.5x 慢动作</option>
                                <option value="0.75">0.75x</option>
                                <option value="1.5">1.5x</option>
                                <option value="2.0">2.0x 快放</option>
                            </select>
                        </div>
                        <div style="margin-bottom:8px"><label style="display:flex;gap:5px;align-items:center"><input id="med-mute" type="checkbox"> 静音</label></div>
                        <div style="margin-bottom:8px"><b>水印文字</b>
                            <input id="med-vid-watermark" type="text" placeholder="可选" style="width:100%;padding:4px;border:1px solid var(--border);border-radius:4px;margin-top:3px">
                        </div>
                        <button class="btn btn-primary" style="width:100%" onclick="applyVideoEdit(${id})">应用并保存（需 ffmpeg）</button>
                        <p style="font-size:10px;color:var(--text-muted);margin-top:8px">⚠️ 视频剪辑需要本机安装 ffmpeg：<code>brew install ffmpeg</code></p>
                    </div>
                </div>
            </div>` : ''}
        </div>`;
        document.body.appendChild(modal);
        // 保存 content data
        window._mediaEditorContent = c;
    } catch(e) {
        toast('加载失败：' + e.message, 'err');
    }
}

function closeMediaEditor() {
    const m = document.getElementById('media-editor-modal');
    if (m) m.remove();
}

function switchMedTab(tab) {
    document.querySelectorAll('.med-tab').forEach(b => b.classList.remove('active'));
    event.target.classList.add('active');
    const ip = document.getElementById('med-image-pane');
    const vp = document.getElementById('med-video-pane');
    if (ip) ip.style.display = tab === 'image' ? 'block' : 'none';
    if (vp) vp.style.display = tab === 'video' ? 'block' : 'none';
}

function updateMedPreview() {
    const c = window._mediaEditorContent;
    const idx = parseInt(document.getElementById('med-img-pick').value || 0);
    const img = document.getElementById('med-img-preview');
    if (img && c.images[idx]) img.src = c.images[idx];
}

async function applyImageEdit(contentId) {
    const c = window._mediaEditorContent;
    const idx = parseInt(document.getElementById('med-img-pick').value || 0);
    const url = c.images[idx];
    const payload = {
        url,
        filter: document.getElementById('med-filter').value || undefined,
        rotate: parseInt(document.getElementById('med-rotate').value) || 0,
        flip: document.getElementById('med-flip').value || undefined,
        brightness: parseFloat(document.getElementById('med-brightness').value),
        contrast: parseFloat(document.getElementById('med-contrast').value),
        saturation: parseFloat(document.getElementById('med-saturation').value),
        watermark_text: document.getElementById('med-watermark').value || undefined,
        watermark_pos: document.getElementById('med-wm-pos').value || 'br',
    };
    try {
        toast('处理中…', 'info');
        const r = await $post('/edit/image', payload);
        if (r.status !== 'success') throw new Error(r.message || '失败');
        // 替换原图
        const newImages = [...c.images];
        newImages[idx] = r.url;
        await fetch(`/api/social/contents/${contentId}`, {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({images: newImages})
        });
        toast('图片已更新 ✓', 'ok');
        closeMediaEditor();
        if (window.render) render();
    } catch(e) {
        toast('编辑失败：' + e.message, 'err');
    }
}

async function applyVideoEdit(contentId) {
    const c = window._mediaEditorContent;
    const start = parseFloat(document.getElementById('med-trim-start').value);
    const end = parseFloat(document.getElementById('med-trim-end').value);
    const payload = {
        url: c.video_url,
        speed: parseFloat(document.getElementById('med-speed').value) || 1.0,
        mute: document.getElementById('med-mute').checked,
        watermark_text: document.getElementById('med-vid-watermark').value || undefined,
    };
    if (!isNaN(start) && !isNaN(end) && end > start) {
        payload.trim = [start, end];
    }
    try {
        toast('剪辑中（最长 5 分钟）…', 'info');
        const r = await $post('/edit/video', payload);
        if (r.status !== 'success') throw new Error(r.message || '失败');
        await fetch(`/api/social/contents/${contentId}`, {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({video_url: r.url})
        });
        toast('视频已更新 ✓', 'ok');
        closeMediaEditor();
        if (window.render) render();
    } catch(e) {
        toast('剪辑失败：' + e.message, 'err');
    }
}

// === 动图生成 ===

// 动图配置弹窗（运动描述 + 分辨率 + GIF画质）
function _showAnimateConfigDialog() {
    return new Promise(resolve => {
        // 移除已有弹窗
        const old = document.getElementById('animate-cfg-modal');
        if (old) old.remove();

        const modal = document.createElement('div');
        modal.id = 'animate-cfg-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.5)';
        modal.innerHTML = `
            <div style="background:var(--bg-card);border-radius:16px;padding:24px;width:380px;max-width:90vw;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:1px solid var(--border)">
                <div style="font-size:16px;font-weight:700;margin-bottom:16px">🎬 动图生成设置</div>
                <div style="margin-bottom:12px">
                    <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🎨 动态效果描述（可选）</label>
                    <textarea id="anim-prompt" rows="2" placeholder="例：微风拂面，头发轻摇，光影缓缓流动" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:var(--bg-input);color:var(--text-primary);resize:vertical">画面缓缓呼吸，光影自然微微流动</textarea>
                </div>
                <div style="margin-bottom:12px">
                    <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">📐 视频分辨率</label>
                    <select id="anim-resolution" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:var(--bg-input);color:var(--text-primary)">
                        <option value="1080p">1080p（高清推荐）</option>
                        <option value="720p" selected>720p（标准）</option>
                        <option value="480p">480p（流畅省流量）</option>
                    </select>
                </div>
                <div style="margin-bottom:16px">
                    <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">🎞️ GIF 画质</label>
                    <select id="anim-gif-quality" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:var(--bg-input);color:var(--text-primary)">
                        <option value="high">高清（宽度960，帧率10）</option>
                        <option value="standard" selected>标准（宽度640，帧率8）</option>
                        <option value="low">流畅（宽度480，帧率8）</option>
                    </select>
                </div>
                <div style="display:flex;gap:10px;justify-content:flex-end">
                    <button id="anim-cancel-btn" style="padding:8px 20px;border-radius:8px;border:1px solid var(--border);background:var(--bg-input);color:var(--text-primary);cursor:pointer;font-size:13px">取消</button>
                    <button id="anim-ok-btn" style="padding:8px 20px;border-radius:8px;border:none;background:linear-gradient(135deg,#ff6b35,#ff2e63);color:#fff;cursor:pointer;font-size:13px;font-weight:600">开始生成</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        // GIF 画质映射
        const gifQualityMap = {
            high:    { width: 960, fps: 10, quality: 85 },
            standard:{ width: 640, fps: 8,  quality: 80 },
            low:     { width: 480, fps: 8,  quality: 70 }
        };

        document.getElementById('anim-cancel-btn').onclick = () => { modal.remove(); resolve(null); };
        document.getElementById('anim-ok-btn').onclick = () => {
            const p = document.getElementById('anim-prompt').value.trim();
            const res = document.getElementById('anim-resolution').value;
            const gq = document.getElementById('anim-gif-quality').value;
            const gifCfg = gifQualityMap[gq] || gifQualityMap.standard;
            modal.remove();
            resolve({
                prompt: p || '',
                resolution: res,
                gifWidth: gifCfg.width,
                gifFps: gifCfg.fps,
                gifQuality: gifCfg.quality
            });
        };
        modal.onclick = (e) => { if (e.target === modal) { modal.remove(); resolve(null); } };
    });
}

async function makeCarouselGif(contentId) {
    const c = window._mediaEditorContent;
    const images = c.images || [];
    if (images.length < 2) { toast('至少需要2张图片', 'err'); return; }
    try {
        toast('正在生成轮播动图…', 'info');
        const r = await $post('/edit/images-to-gif', {
            urls: images,
            duration: 500,
            loop: 0
        }, { timeout: 60000 });
        if (r.status !== 'success') throw new Error(r.message || '生成失败');
        // 将 GIF URL 追加到帖子配图
        const newImages = [...images, r.url];
        await fetch(`/api/social/contents/${contentId}`, {
            method: 'PUT',
            headers: _authHeaders({'Content-Type': 'application/json'}),
            body: JSON.stringify({images: newImages})
        });
        toast('轮播动图已生成 ✓（已追加到最后一张配图）', 'ok');
        closeMediaEditor();
        if (window.render) render();
    } catch(e) {
        toast('轮播动图生成失败：' + e.message, 'err');
    }
}

// === 视频拼接 ===
let _concatClips = []; // [{id, url, title}]

function _renderConcatClips() {
    const area = document.getElementById('concat-clips-area');
    const btn = document.getElementById('concat-go-btn');
    if (!area || !btn) return;
    if (!_concatClips.length) {
        area.innerHTML = '<span style="color:var(--text-muted);font-size:12px">点击「选择视频片段」从素材库添加视频</span>';
        btn.style.opacity = '0.5'; btn.style.pointerEvents = 'none';
        return;
    }
    btn.style.opacity = '1'; btn.style.pointerEvents = 'auto';
    area.innerHTML = _concatClips.map((c, i) => `
        <div style="display:flex;align-items:center;gap:6px;background:var(--bg-input);border:1px solid var(--border);border-radius:8px;padding:6px 10px;cursor:grab;font-size:12px" draggable="true"
             ondragstart="event.dataTransfer.setData('text/plain','${i}');this.style.opacity='0.5'"
             ondragend="this.style.opacity='1'"
             ondragover="event.preventDefault();this.style.borderColor='var(--accent)'"
             ondragleave="this.style.borderColor='var(--border)'"
             ondrop="_concatReorder(${i},event);this.style.borderColor='var(--border)'">
            <span style="color:var(--accent);font-weight:700;min-width:18px">${i+1}</span>
            <video src="${c.url}" muted style="width:36px;height:36px;object-fit:cover;border-radius:4px;background:#000" preload="metadata"></video>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:120px" title="${escapeHtml(c.title)}">${escapeHtml(c.title)}</span>
            <button style="background:none;border:none;cursor:pointer;color:#d32f2f;font-size:14px;padding:0 2px" onclick="_concatClips.splice(${i},1);_renderConcatClips()">×</button>
        </div>
    `).join('') + `<button style="background:none;border:1px dashed var(--border);border-radius:8px;padding:6px 12px;cursor:pointer;font-size:12px;color:var(--text-muted)" onclick="showConcatPicker()">+ 添加</button>`;
}

function _concatReorder(targetIdx, event) {
    const srcIdx = parseInt(event.dataTransfer.getData('text/plain'));
    if (isNaN(srcIdx) || srcIdx === targetIdx) return;
    const item = _concatClips.splice(srcIdx, 1)[0];
    _concatClips.splice(targetIdx, 0, item);
    _renderConcatClips();
}

async function showConcatPicker() {
    try {
        const items = await $get('/media?type=video&_limit=100');
        if (!items || !items.length) { toast('素材库暂无视频，请先上传或解析', 'info'); return; }
        const selected = new Set(_concatClips.map(c => c.id));
        const modal = document.createElement('div');
        modal.id = 'concat-lib-modal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:99991;display:flex;align-items:center;justify-content:center;padding:20px';
        modal.innerHTML = `
            <div style="background:var(--bg-card);border-radius:16px;padding:24px;width:560px;max-width:90vw;max-height:80vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:1px solid var(--border)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                    <h3 style="margin:0;font-size:16px">📂 选择视频片段</h3>
                    <span style="font-size:12px;color:var(--text-muted)">点击选中/取消，然后确认</span>
                </div>
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px">
                    ${items.map(a => {
                        let url = a.file_path || '';
                        if (url.startsWith('/Users/kevin/WorkBuddy/Claw/')) url = url.replace('/Users/kevin/WorkBuddy/Claw', '');
                        const isSelected = selected.has(a.id);
                        return `<div class="concat-pick-item" data-id="${a.id}" data-url="${url}" data-title="${escapeHtml(a.title||a.name)}"
                            style="position:relative;border:2px solid ${isSelected?'var(--accent)':'var(--border)'};border-radius:8px;overflow:hidden;cursor:pointer;transition:border-color .2s"
                            onclick="this.style.borderColor=this.style.borderColor==='var(--accent)'?'var(--border)':'var(--accent)';">
                            <video src="${url}" muted preload="metadata" style="width:100%;aspect-ratio:1;object-fit:cover;background:#000"></video>
                            <div style="padding:4px 6px;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--bg-input)">${escapeHtml(a.title||a.name)}</div>
                            ${isSelected ? '<div style="position:absolute;top:4px;right:4px;width:18px;height:18px;border-radius:50%;background:var(--accent);color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center">✓</div>' : ''}
                        </div>`;
                    }).join('')}
                </div>
                <div style="display:flex;gap:10px;justify-content:flex-end">
                    <button style="padding:8px 20px;border-radius:8px;border:1px solid var(--border);background:var(--bg-input);color:var(--text-primary);cursor:pointer;font-size:13px" onclick="document.getElementById('concat-lib-modal').remove()">取消</button>
                    <button style="padding:8px 20px;border-radius:8px;border:none;background:linear-gradient(135deg,#8b5cf6,#6366f1);color:#fff;cursor:pointer;font-size:13px;font-weight:600" onclick="_confirmConcatPick()">确认选择</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    } catch(e) { toast('加载素材库失败', 'err'); }
}

function _confirmConcatPick() {
    const items = document.querySelectorAll('.concat-pick-item');
    const newClips = [];
    items.forEach(el => {
        if (el.style.borderColor === 'var(--accent)') {
            newClips.push({ id: parseInt(el.dataset.id), url: el.dataset.url, title: el.dataset.title });
        }
    });
    // 合并去重
    const existingIds = new Set(_concatClips.map(c => c.id));
    for (const c of newClips) {
        if (!existingIds.has(c.id)) _concatClips.push(c);
    }
    // 删除未选中的
    const newIds = new Set(newClips.map(c => c.id));
    _concatClips = _concatClips.filter(c => newIds.has(c.id));
    _renderConcatClips();
    document.getElementById('concat-lib-modal')?.remove();
}

async function doVideoConcat() {
    if (_concatClips.length < 2) { toast('至少需要2个视频片段', 'err'); return; }
    const statusEl = document.getElementById('concat-status');
    const btn = document.getElementById('concat-go-btn');
    if (statusEl) statusEl.textContent = '⏳ 正在拼接，请稍候…（可能需要 1-3 分钟）';
    if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; }
    try {
        const r = await $post('/edit/video-concat', {
            urls: _concatClips.map(c => c.url),
            resolution: document.getElementById('concat-resolution')?.value || '720p',
            transition: document.getElementById('concat-transition')?.value || 'none',
            transition_duration: 0.5,
            mute_original: document.getElementById('concat-mute')?.checked || false,
        }, { timeout: 420000 });
        if (r.status !== 'success') throw new Error(r.message || '拼接失败');
        toast(`✅ 视频拼接完成！共 ${r.clips} 个片段，总时长 ${r.duration}s`, 'ok');
        // 保存到素材库
        try {
            await $post('/media/save-url', { url: r.url, title: `拼接视频_${new Date().toLocaleDateString()}`, file_type: 'video' });
        } catch(e) {}
        // 重置
        _concatClips = [];
        _renderConcatClips();
        pgMedia(document.getElementById('app')); // 刷新素材库
    } catch(e) {
        toast('视频拼接失败：' + e.message, 'err');
    } finally {
        if (statusEl) statusEl.textContent = '';
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
    }
}

async function makeAnimateGif(contentId) {
    const c = window._mediaEditorContent;
    const images = c.images || [];
    const idx = parseInt(document.getElementById('med-img-pick')?.value || 0);
    const imageUrl = images[idx] || images[0];
    if (!imageUrl) { toast('没有可用的图片', 'err'); return; }

    // 弹出配置弹窗（运动描述 + 分辨率 + GIF画质）
    const cfg = await _showAnimateConfigDialog();
    if (!cfg) return;  // 用户取消

    try {
        toast('✨ AI 正在让图片动起来（约1-5分钟），请耐心等待…', 'info');
        const r = await $post('/edit/image-animate', {
            image_url: imageUrl,
            prompt: cfg.prompt || undefined,
            duration: 5,
            resolution: cfg.resolution,
            format: 'gif',
            gif_fps: cfg.gifFps,
            gif_width: cfg.gifWidth,
            gif_quality: cfg.gifQuality
        }, { timeout: 360000 });  // 6分钟超时
        if (r.status !== 'success') throw new Error(r.message || '生成失败');
        // 追加到配图
        const newImages = [...images, r.url];
        await fetch(`/api/social/contents/${contentId}`, {
            method: 'PUT',
            headers: _authHeaders(),
            body: JSON.stringify({images: newImages})
        });
        toast('动图已生成 ✓（已追加到最后一张配图）', 'ok');
        closeMediaEditor();
        if (window.render) render();
    } catch(e) {
        toast('动图生成失败：' + e.message, 'err');
    }
}

// === 内容编辑：图片/视频管理 ===
let _editImages = [];  // 当前编辑的图片URL列表
let _editVideoUrl = ''; // 当前编辑的视频URL

function renderEditImages() {
    const grid = document.getElementById('edit-img-grid');
    if (!grid) return;
    grid.innerHTML = '';
    _editImages.forEach((url, idx) => {
        const div = document.createElement('div');
        div.draggable = true;
        div.dataset.idx = idx;
        div.style.cssText = 'position:relative;width:80px;height:80px;border-radius:6px;overflow:hidden;border:1px solid var(--border);flex-shrink:0;cursor:grab;transition:opacity 0.2s,transform 0.2s';
        div.innerHTML = `<img src="${url}" draggable="false" style="width:100%;height:100%;object-fit:cover;pointer-events:none" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22><text y=%2228%22 font-size=%2212%22>404</text></svg>'">
            <span style="position:absolute;top:2px;left:2px;background:rgba(0,0,0,0.55);color:#fff;font-size:10px;padding:1px 5px;border-radius:8px;line-height:1.2;pointer-events:none">${idx+1}</span>
            <button type="button" onclick="editRemoveImg(${idx})" style="position:absolute;top:2px;right:2px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,0.65);color:#fff;border:none;cursor:pointer;font-size:11px;line-height:18px;padding:0">×</button>`;
        // 拖拽事件
        div.addEventListener('dragstart', (e) => {
            div.style.opacity = '0.4';
            div.style.cursor = 'grabbing';
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(idx));
        });
        div.addEventListener('dragend', () => {
            div.style.opacity = '1';
            div.style.cursor = 'grab';
            // 清掉所有占位高亮
            grid.querySelectorAll('[data-dragover]').forEach(el => {
                el.style.boxShadow = '';
                delete el.dataset.dragover;
            });
        });
        div.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (!div.dataset.dragover) {
                div.dataset.dragover = '1';
                div.style.boxShadow = 'inset 0 0 0 2px var(--fire-1, #ff6b35)';
            }
        });
        div.addEventListener('dragleave', () => {
            div.style.boxShadow = '';
            delete div.dataset.dragover;
        });
        div.addEventListener('drop', (e) => {
            e.preventDefault();
            const fromIdx = parseInt(e.dataTransfer.getData('text/plain'));
            const toIdx = parseInt(div.dataset.idx);
            if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) return;
            // 移动数组元素
            const [moved] = _editImages.splice(fromIdx, 1);
            _editImages.splice(toIdx, 0, moved);
            renderEditImages();
        });
        grid.appendChild(div);
    });
    const hidden = document.getElementById('edit-images-hidden');
    if (hidden) hidden.value = _editImages.join(',');
    // 提示文案
    const tip = document.getElementById('edit-img-tip');
    if (tip) tip.style.display = _editImages.length > 1 ? 'block' : 'none';
}

function editRemoveImg(idx) {
    _editImages.splice(idx, 1);
    renderEditImages();
}

async function editHandleFiles(files) {
    if (!files || !files.length) return;
    for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        try {
            const fd = new FormData();
            fd.append('file', file);
            const r = await fetch(API + '/media/upload', { method: 'POST', body: fd, headers: _authHeaders() });
            if (r.status === 401) { _handle401(); return; }
            const d = await r.json();
            // 后端返回 file_path（相对URL），兼容旧字段 url/remote_url
            const url = d.remote_url || d.url || d.file_path;
            if (url) {
                _editImages.push(url);
            } else {
                toast('上传失败: ' + (d.error || d.detail || '未知错误'), 'err');
            }
        } catch(e) { toast('上传异常: ' + e.message, 'err'); }
    }
    renderEditImages();
}

function renderEditVideo() {
    const preview = document.getElementById('edit-video-preview');
    if (!preview) return;
    if (_editVideoUrl) {
        const isVideo = _editVideoUrl.match(/\.(mp4|mov|webm|m4v)/i);
        if (isVideo) {
            preview.innerHTML = `<div style="position:relative;display:inline-block">
                <video src="${_editVideoUrl}" style="max-width:200px;max-height:120px;border-radius:6px" controls></video>
                <button type="button" onclick="editRemoveVideo()" style="position:absolute;top:2px;right:2px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,0.65);color:#fff;border:none;cursor:pointer;font-size:11px;line-height:18px;padding:0">×</button>
            </div>`;
        } else {
            preview.innerHTML = `<div style="position:relative;display:inline-block">
                <img src="${_editVideoUrl}" style="max-width:200px;max-height:120px;border-radius:6px">
                <button type="button" onclick="editRemoveVideo()" style="position:absolute;top:2px;right:2px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,0.65);color:#fff;border:none;cursor:pointer;font-size:11px;line-height:18px;padding:0">×</button>
            </div>`;
        }
    } else {
        preview.innerHTML = '';
    }
    document.getElementById('edit-video-hidden').value = _editVideoUrl;
}

function editRemoveVideo() {
    _editVideoUrl = '';
    renderEditVideo();
}

async function editHandleVideo(file) {
    if (!file) return;
    try {
        const fd = new FormData();
        fd.append('file', file);
        const r = await fetch(API + '/media/upload', { method: 'POST', body: fd, headers: _authHeaders() });
        if (r.status === 401) { _handle401(); return; }
        const d = await r.json();
        const url = d.remote_url || d.url || d.file_path;
        if (url) {
            _editVideoUrl = url;
        } else {
            toast('上传失败: ' + (d.error || d.detail || '未知错误'), 'err');
        }
    } catch(e) { toast('上传异常: ' + e.message, 'err'); }
    renderEditVideo();
}

async function editContent(id) {
    try {
        const c = await $get(`/contents/${id}`);
        _currentEditId = id;
        _editImages = c.images || [];
        _editVideoUrl = c.video_url || '';
        const f = document.getElementById('form-edit');
        if (!f) { toast('编辑表单不存在，请刷新页面', 'err'); return; }
        // 用 querySelector 访问，避免 form.id 与 input[name=id] 冲突
        const setVal = (name, val) => {
            const el = f.querySelector(`[name="${name}"]`);
            if (el) el.value = val;
        };
        setVal('id', c.id);
        setVal('title', c.title || '');
        setVal('body', c.body || '');
        setVal('platform', c.platform || 'xiaohongshu');
        setVal('status', c.status || 'draft');
        setVal('tags', (c.tags || []).join(','));
        renderEditImages();
        renderEditVideo();
        openM('modal-edit');
    } catch(e) {
        console.error('editContent error:', e);
        toast('加载失败: ' + (e.message || e), 'err');
    }
}

async function saveEdit(e) {
    e.preventDefault();
    const f = e.target;
    const getVal = (name) => {
        const el = f.querySelector(`[name="${name}"]`);
        return el ? el.value : '';
    };
    const id = getVal('id');
    const data = {
        title: getVal('title'),
        body: getVal('body'),
        platform: getVal('platform'),
        status: getVal('status'),
        tags: getVal('tags') ? getVal('tags').split(',').map(s => s.trim()).filter(Boolean) : [],
        images: _editImages,
        video_url: _editVideoUrl || null,
    };
    try {
        await $put(`/contents/${id}`, data);
        toast('保存成功', 'ok');
        closeM('modal-edit');
        if (page === 'contents') pgContents(document.getElementById('app'));
    } catch(err) { toast('保存失败: ' + err.message, 'err'); }
}

async function delContent(id) {
    // 所有登录用户都能尝试删除（后端校验所有权：admin 删任意，普通/运营只能删自己的）
    if (!confirm('确定删除这条内容吗？删除后无法恢复。')) return;
    try {
        await $del(`/contents/${id}`);
        toast('已删除', 'ok');
        if (page === 'contents') pgContents(document.getElementById('app'));
    } catch(err) {
        // 后端 403 会返回 "只能删除自己创建的帖子"
        toast(err.message || '删除失败', 'err');
    }
}

async function toggleContentFeatured(id) {
    try {
        const r = await $post('/contents/' + id + '/toggle-featured', {});
        toast(r.is_featured ? '已设为精选' : '已取消精选', 'ok');
        if (page === 'contents') {
            // 刷新列表（更新精选状态）
            S.contents = await $get('/contents?limit=500' + (_contentKw ? '&keyword=' + encodeURIComponent(_contentKw) : ''));
            document.getElementById('clist').innerHTML = renderCards(_contentStatusFilter==='all'?S.contents:S.contents.filter(c=>c.status===_contentStatusFilter));
        }
    } catch(e) { toast(e.message, 'err'); }
}

async function realPublish(id) {
    if (!requirePublishRole()) return;
    if (!S.accounts.length) {
        S.accounts = await $get('/accounts');
    }
    if (!S.accounts.length) {
        toast('请先绑定平台账号', 'err');
        return;
    }
    // 根据内容的 platform 字段匹配对应平台的账号
    const content = S.contents.find(c => c.id === id);
    const targetPlatform = content?.platform || 'xiaohongshu';
    const pmap = {xiaohongshu:'小红书', douyin:'抖音', wechat_channel:'视频号', personal_website:'个人网站'};
    const targetAcc = S.accounts.find(a => a.platform === targetPlatform && a.is_active);
    const accId = targetAcc ? targetAcc.id : S.accounts[0].id;
    const platformName = pmap[targetPlatform] || targetPlatform;
    if (!confirm(`发布到${platformName}（需要已登录），确认？`)) return;
    
    toast('发布中，请稍候（约30-60秒）...', '');
    try {
        const r = await fetch(API + `/publish/real?content_id=${id}&account_id=${accId}`, { method: 'POST', headers: _authHeaders() });
        const d = await r.json();
        if (d.status === 'success') {
            toast('✅ 发布成功！', 'ok');
            if (page === 'contents') pgContents(document.getElementById('app'));
        } else {
            const errMsg = d.error || d.message || '未知错误';
            toast(`❌ 发布失败`, 'err');
            alert(`发布失败详情：\n\n${errMsg}`);
        }
    } catch(err) { toast('发布异常: ' + err.message, 'err'); }
}

// === 本地发布（走本地电脑公网出口） ===
async function localPublish(id) {
    if (!requirePublishRole()) return;
    if (!S.accounts.length) {
        try { S.accounts = await $get('/accounts'); } catch(e) {}
    }
    const content = S.contents.find(c => c.id === id);
    const targetPlatform = content?.platform || 'douyin';
    const pmap = {xiaohongshu:'小红书', douyin:'抖音'};
    const pname = pmap[targetPlatform] || targetPlatform;
    const acc = S.accounts.find(a => a.platform === targetPlatform && a.is_active)
             || S.accounts.find(a => a.platform === targetPlatform);
    if (!acc) { toast(`请先绑定${pname}账号`, 'err'); return; }
    if (!confirm(`将《${content?.title || ''}》加入本地发布队列？\n\n任务将由你本地电脑运行的发布 Agent 自动领取，通过本地网络发布到${pname}（账号：${acc.account_name}）。`)) return;
    try {
        const r = await $post(`/agent/jobs/enqueue?content_id=${id}&account_id=${acc.id}`, {});
        toast('✅ 已加入本地发布队列，Agent 在线时约 10 秒内领取', 'ok');
        if (document.getElementById('agent-queue-list')) refreshAgentQueue();
    } catch(e) { toast('入队失败: ' + e.message, 'err'); }
}

// === 一键三端 / 矩阵发布 ===
async function publishMatrix(id, asDraft) {
    if (!requirePublishRole()) return;
    asDraft = !!asDraft;
    // 矩阵模式：让用户勾选要发的账号（同平台多账号）
    if (!S.accounts || !S.accounts.length) {
        try { S.accounts = await $get('/accounts'); } catch(e) {}
    }
    const accs = S.accounts || [];
    if (!accs.length) { toast('暂无任何账号，请先到「账号中心」绑定', 'err'); return; }
    // 根据内容的 platform 默认勾选对应账号
    const content = S.contents.find(c => c.id === id);
    const targetPlatform = content?.platform || '';
    const titleText = asDraft ? '📝 矩阵存草稿 · 选择目标账号' : '🎯 矩阵发布 · 选择目标账号';
    const subtitleText = asDraft
        ? '勾选要存到草稿箱的账号（可多选，将把内容填入对应平台的发布页并保存为草稿，不会发布上线）'
        : '勾选要发布到的账号（可多选，同平台多个账号会并发发布）';
    const okBtnText = asDraft ? '📝 存入所选账号草稿箱' : '🚀 发布到所选账号';
    const okBtnStyle = asDraft ? 'background:#6366f1;border:none;color:#fff' : '';
    const html = `
        <div id="modal-matrix" class="modal-overlay" data-dynamic="true" onclick="if(event.target.id==='modal-matrix')closeM('modal-matrix')">
            <div class="modal" style="max-width:520px;max-height:80vh;overflow-y:auto">
                <h3>${titleText}</h3>
                <p style="font-size:12px;color:var(--text-muted);margin:6px 0 14px">${subtitleText}</p>
                <div style="max-height:50vh;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:6px">
                    ${accs.map(a => `
                        <label style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:6px;cursor:pointer" onmouseover="this.style.background='var(--bg-input)'" onmouseout="this.style.background='transparent'">
                            <input type="checkbox" class="matrix-acc" value="${a.id}" ${a.platform === targetPlatform ? 'checked' : ''} style="accent-color:var(--fire-1)">
                            <span class="plogo ${pLogo(a.platform)}" style="width:22px;height:22px;display:inline-block;flex-shrink:0"></span>
                            <div style="flex:1">
                                <div style="font-size:13px;font-weight:600">${escapeHtml(a.account_name)} <span class="badge badge-gray" style="font-size:10px;margin-left:4px">${pName(a.platform)}</span></div>
                                <div style="font-size:11px;color:var(--text-muted)">${a.is_active?'当前活跃':'未激活'}</div>
                            </div>
                        </label>
                    `).join('')}
                </div>
                <div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end">
                    <button class="btn btn-outline" onclick="closeM('modal-matrix')">取消</button>
                    <button class="btn btn-primary" style="${okBtnStyle}" onclick="doMatrixPublish(${id}, ${asDraft})">${okBtnText}</button>
                </div>
            </div>
        </div>`;
    document.body.insertAdjacentHTML('beforeend', html);
    document.getElementById('modal-matrix').classList.add('show');
}

async function doMatrixPublish(id, asDraft) {
    asDraft = !!asDraft;
    const modal = document.getElementById('modal-matrix');
    const checks = modal ? modal.querySelectorAll('.matrix-acc:checked') : [];
    const accountIds = Array.from(checks).map(c => parseInt(c.value));
    if (!accountIds.length) { toast('请至少勾选一个账号', 'err'); return; }
    closeM('modal-matrix');
    // 清理 DOM 防止累积
    if (modal) modal.remove();
    const payload = { account_ids: accountIds };
    if (asDraft) payload.draft = true;
    await _publishWithProgress(id, payload);
}

async function publishAll(id, platforms) {
    if (!requirePublishRole()) return;
    platforms = platforms || ['xiaohongshu', 'douyin', 'wechat_channel'];
    const pmap = {xiaohongshu:'小红书', douyin:'抖音', wechat_channel:'视频号', personal_website:'个人网站'};
    const pnames = platforms.map(p => pmap[p] || p).join('、');
    if (!confirm(`将同步发布到【${pnames}】，使用每个平台的「活跃」账号。\n\n如需发到多个账号，请用矩阵发布。`)) return;
    await _publishWithProgress(id, { platforms });
}

async function _publishWithProgress(id, payload) {
    const pmap = {xiaohongshu:'小红书', douyin:'抖音', wechat_channel:'视频号', personal_website:'个人网站'};
    // 计算要显示的"行"（按 account_ids 或 platforms）
    let rows = [];
    if (payload.account_ids) {
        const accs = (S.accounts||[]).filter(a => payload.account_ids.includes(a.id));
        rows = accs.map(a => ({key:`acc-${a.id}`, label:`${pmap[a.platform]||a.platform}: ${a.account_name}`, accountId:a.id}));
    } else {
        rows = (payload.platforms||[]).map(p => ({key:`plat-${p}`, label:pmap[p]||p, platform:p}));
    }

    const isDraft = !!payload.draft;
    const modalTitle = isDraft ? '📝 存草稿中…' : '🚀 发布中…';
    const modalHint = isDraft ? '正在把内容填入目标账号的草稿箱，请稍候…' : '预计 30-90 秒，请耐心等待';
    const modalHtml = `
        <div id="modal-publish-all" class="modal-overlay" data-dynamic="true" onclick="if(event.target.id==='modal-publish-all')closeM('modal-publish-all')">
            <div class="modal" style="max-width:600px;max-height:85vh;overflow-y:auto">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                    <h3 style="margin:0">${modalTitle}</h3>
                    <button onclick="closeM('modal-publish-all')" style="background:transparent;border:none;font-size:22px;cursor:pointer;color:var(--text-muted)">×</button>
                </div>
                <div id="pub-progress" style="display:flex;flex-direction:column;gap:10px">
                    ${rows.map(r => `
                        <div id="pub-${r.key}" style="display:flex;align-items:flex-start;gap:10px;padding:10px;background:var(--bg-input);border-radius:8px">
                            <span class="spinner-sm" style="width:16px;height:16px;border:2px solid var(--fire-1);border-top-color:transparent;border-radius:50%;animation:spin 0.8s linear infinite;flex-shrink:0;margin-top:2px"></span>
                            <span style="flex:1"><strong>${r.label}</strong> · ${isDraft ? '存草稿中…' : '发布中…'}</span>
                        </div>
                    `).join('')}
                </div>
                <div id="pub-summary" style="margin-top:16px;padding:12px;background:var(--bg-input);border-radius:8px;font-size:13px;color:var(--text-secondary);text-align:center">${modalHint}</div>
                <div style="margin-top:16px;display:flex;justify-content:flex-end">
                    <button class="btn btn-outline" id="pub-close-btn" onclick="closeM('modal-publish-all')" disabled style="opacity:0.5">关闭</button>
                </div>
            </div>
        </div>
        <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    document.getElementById('modal-publish-all').classList.add('show');

    try {
        const d = await $post('/publish/all', { content_id: id, ...payload });
        const matrix = d.matrix || [];
        for (const row of rows) {
            const el = document.getElementById('pub-' + row.key);
            if (!el) continue;
            // 根据 account_id 或 platform 找到对应 result
            const r = matrix.find(m =>
                (row.accountId && m.account_id === row.accountId) ||
                (row.platform && m.platform === row.platform && !row.accountId)
            ) || { success: false, error: '无响应' };
            const ok = r.success;
            const icon = ok ? (isDraft ? '📝' : '✅') : '❌';
            // 中文化错误消息
            let msg = '';
            if (ok) {
                msg = isDraft ? '已存入草稿箱' : '发布成功';
            } else {
                msg = r.error || '失败';
                const abortKws = ['signal is aborted', 'aborterror', 'aborted without reason', 'without reason'];
                if (abortKws.some(kw => msg.toLowerCase().includes(kw))) {
                    msg = isDraft ? '已存入草稿（请到平台确认）' : '发布超时，请到平台确认发布结果';
                } else if (msg.includes('timeout') || msg.includes('Timeout')) {
                    msg = isDraft ? '存草稿超时，请到平台确认' : '发布超时，请到平台确认';
                } else if (msg.includes('短信验证') || msg.includes('风控') || msg.includes('设备验证')) {
                    msg = '需要短信验证！请立即前往【账号中心】找到抖音账号，点击「重登」查看实时画面并输入验证码。脚本将等待 3 分钟。';
                }
            }
            el.innerHTML = `
                <span style="font-size:18px;flex-shrink:0">${icon}</span>
                <div style="flex:1;min-width:0">
                    <div style="font-weight:600;margin-bottom:4px">${row.label}</div>
                    <div style="font-size:12px;color:${ok?'var(--success)':'var(--danger)'};line-height:1.5;word-break:break-all;white-space:pre-wrap">${escapeHtml(msg)}</div>
                </div>
            `;
            el.style.borderLeft = `3px solid ${ok ? 'var(--success)' : 'var(--danger)'}`;
        }
        const summary = document.getElementById('pub-summary');
        if (summary) {
            summary.innerHTML = `<strong>${d.summary||''}</strong>`;
            summary.style.color = d.success_count === rows.length ? 'var(--success)' : d.success_count > 0 ? 'var(--fire-1)' : 'var(--danger)';
        }
        const btn = document.getElementById('pub-close-btn');
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
        if (page === 'contents') pgContents(document.getElementById('app'));
        if (page === 'dashboard') pgDash(document.getElementById('app'));
    } catch(err) {
        // 网络/超时错误中文化处理
        let errMsg = err.message || '未知错误';
        const abortKws = ['signal is aborted', 'aborterror', 'aborted without reason', 'without reason'];
        if (abortKws.some(kw => errMsg.toLowerCase().includes(kw))) {
            errMsg = '发布请求已提交，请到平台确认发布结果';
        } else if (errMsg.includes('timeout') || errMsg.includes('Timeout')) {
            errMsg = '请求超时，请稍后检查发布结果';
        } else if (errMsg.includes('Failed to fetch') || errMsg.includes('NetworkError')) {
            errMsg = '网络连接失败，请检查网络后重试';
        }
        toast('发布提示：' + errMsg, 'err');
        const summary = document.getElementById('pub-summary');
        if (summary) { summary.innerHTML = '⚠️ ' + escapeHtml(errMsg); summary.style.color = 'var(--fire-1)'; }
        const btn = document.getElementById('pub-close-btn');
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
    }
}

// === 账号管理操作 ===
async function setAccountActive(id) {
    try {
        const r = await $post(`/accounts/${id}/set-active`, { is_active: true });
        toast(r.message || '已切换', 'ok');
        pgAccounts(document.getElementById('app'));
    } catch(e) { toast('切换失败：'+e.message, 'err'); }
}

async function deleteAccount(id, name) {
    if (!confirm(`确认删除账号「${name}」？\n删除后该账号的发布记录仍保留，但无法再用于发布。`)) return;
    try {
        await $del(`/accounts/${id}`);
        toast('已删除', 'ok');
        // 刷新账号缓存
        try { S.accounts = await $get('/accounts'); } catch(e) {}
        pgAccounts(document.getElementById('app'));
    } catch(e) { toast('删除失败：'+e.message, 'err'); }
}

async function renameAccount(id, oldName) {
    const newName = prompt('新名称', oldName);
    if (!newName || newName === oldName) return;
    try {
        await $put(`/accounts/${id}`, { account_name: newName });
        toast('已改名', 'ok');
        pgAccounts(document.getElementById('app'));
    } catch(e) { toast('改名失败：'+e.message, 'err'); }
}

// === 编辑个人网站账号 ===
function editWebsiteAccount(accountId) {
    const acct = (S.accounts || []).find(a => a.id === accountId);
    if (!acct || acct.platform !== 'personal_website') { toast('账号不存在', 'err'); return; }
    const cfg = acct.config || {};
    // 先切换到个人网站面板再填充值
    document.getElementById('login-platform').value = 'personal_website';
    onLoginPlatformChange();
    // 填充字段
    document.getElementById('login-name').value = acct.account_name || '';
    document.getElementById('web-url').value = (cfg.site_url || '').replace(/^https?:\/\//, '');
    document.getElementById('web-username').value = cfg.username || '';
    document.getElementById('web-password').value = cfg.password || '';
    document.getElementById('web-apitype').value = cfg.api_type || 'wordpress';
    // 手动触发自定义接口字段显隐
    const isCustom = (cfg.api_type || 'wordpress') === 'custom';
    const g = document.getElementById('web-custom-ep-group');
    const k = document.getElementById('web-apikey-group');
    if (g) g.style.display = isCustom ? 'block' : 'none';
    if (k) k.style.display = isCustom ? 'block' : 'none';
    document.getElementById('web-custom-ep').value = cfg.custom_endpoint || '';
    document.getElementById('web-apikey').value = cfg.api_key || '';
    // 存储编辑状态
    _editingAccountId = accountId;
    // 修改保存按钮文案
    const saveBtn = document.querySelector('#website-section .btn-primary');
    if (saveBtn) saveBtn.textContent = '保存修改';
    openM('modal-login');
}

let _editingAccountId = null;

// === 账号扫码 ===
let _scanAccountId = null;
let _scanPlatform = null;

async function scanLogin(accountId, forceRelogin) {
    _scanAccountId = accountId;
    openM('modal-scan');
    // 直接从 API 拉取账号信息，不依赖 S.accounts（新增账号时 S.accounts 可能未刷新）
    let acc = null;
    try {
        const r = await $get(`/accounts/${accountId}`);
        acc = r;
    } catch(e) {
        acc = (S.accounts || []).find(a => a.id === accountId);
    }
    _scanPlatform = acc ? acc.platform : null;
    const box = document.getElementById('scan-box');
    const platName = _scanPlatform === 'xiaohongshu' ? '小红书' :
                     _scanPlatform === 'douyin' ? '抖音' :
                     _scanPlatform === 'wechat_channel' ? '视频号' : '平台';
    const loginUrls = {
        xiaohongshu: 'https://creator.xiaohongshu.com/login',
        douyin: 'https://creator.douyin.com/',
        wechat_channel: 'https://channels.weixin.qq.com/login.html?from=assistant',
    };
    const loginUrl = loginUrls[_scanPlatform] || '';
    const scanApp = _scanPlatform === 'xiaohongshu' ? '小红书 APP' :
                    _scanPlatform === 'douyin' ? '抖音 APP' :
                    _scanPlatform === 'wechat_channel' ? '微信' : 'APP';

    // 实时远程扫码界面
    box.innerHTML = `
        <div style="padding:16px;text-align:center;max-width:600px;margin:0 auto">
            <h4 style="margin:0 0 12px 0;color:var(--text-primary)">🔐 ${platName} 扫码登录</h4>
            <p style="font-size:12px;color:var(--text-muted);margin-bottom:16px">服务器正在打开${platName}登录页，请用 ${scanApp} 扫描下方二维码</p>
            <div id="live-frame-box" style="position:relative;min-height:200px;background:#111;border-radius:10px;overflow:hidden;border:1px solid var(--border)">
                <div class="spinner" style="margin:60px auto"></div>
                <p style="font-size:12px;color:var(--text-muted);margin-top:10px">正在启动浏览器…</p>
            </div>
            <div style="margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                <button class="btn btn-primary btn-sm" onclick="startLiveLogin(${accountId})">🔄 重新启动</button>
                <button class="btn btn-success btn-sm" onclick="checkLoginStatus()">✅ 检查登录状态</button>
                ${_scanPlatform === 'douyin' ? `<button class="btn btn-sm" style="background:#f59e0b;color:#fff" onclick="triggerVerify(${accountId})" title="抖音发布需短信验证时点此触发验证弹窗">🔐 触发发布验证</button>` : ''}
                <button class="btn btn-sm" style="background:#333;color:#aaa" onclick="stopLiveLogin(${accountId})">⏹ 关闭会话</button>
            </div>
            <!-- 交互区域：用于二次验证（输入验证码等） -->
            <div id="live-interact-box" style="margin-top:12px;padding:10px;background:var(--bg-secondary);border-radius:8px;border:1px solid var(--border)">
                <p style="font-size:11px;color:var(--text-muted);margin:0 0 8px 0">📝 需要输入验证码？先点击画面中的输入框，再在下方输入内容：</p>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                    <input id="live-input-text" type="text" placeholder="输入验证码/手机号…" 
                        style="flex:1;min-width:120px;padding:6px 10px;border-radius:6px;border:1px solid var(--border);background:var(--bg-primary);color:var(--text-primary);font-size:13px"
                        onkeydown="if(event.key==='Enter')liveInteract(${accountId},'type')">
                    <button class="btn btn-sm" style="background:var(--primary);color:#fff;font-size:12px" onclick="liveInteract(${accountId},'type')" title="逐字符输入（兼容所有框架）">输入</button>
                    <button class="btn btn-sm" style="background:#555;color:#ddd;font-size:12px" onclick="liveInteract(${accountId},'press','Enter')">回车</button>
                    <button class="btn btn-sm" style="background:#555;color:#ddd;font-size:12px" onclick="liveInteract(${accountId},'press','Tab')">Tab</button>
                </div>
            </div>
            <p style="font-size:11px;color:var(--text-muted);margin-top:10px">🖱 点击画面可直接操控远程浏览器 · 画面每 2 秒刷新 · 扫码成功后自动检测 · 需要验证时可在上方输入</p>
        </div>
    `;
    startLiveLogin(accountId);
}

// === 实时远程扫码 ===
let _liveInterval = null;

async function startLiveLogin(accountId) {
    // 停止之前的轮询
    if (_liveInterval) { clearInterval(_liveInterval); _liveInterval = null; }
    window._liveCheckCount = 0;  // 重置自动检查计数器
    const box = document.getElementById('live-frame-box');
    if (box) box.innerHTML = `<div class="spinner" style="margin:60px auto"></div><p style="font-size:12px;color:var(--text-muted);margin-top:10px">正在启动浏览器（约 10-30 秒）…</p>`;

    try {
        const r = await $post(`/accounts/${accountId}/login/live/start`, {}, {timeout: 35000});
        // status 可能是 "starting"（后台线程执行中）
        toast('浏览器正在启动，稍后显示截图…', 'ok');
        // 开始轮询截图（即使后台还没 ready，frame 接口会返回 starting 状态）
        _liveInterval = setInterval(() => fetchLiveFrame(accountId), 2000);
        // 立即拉一帧
        setTimeout(() => fetchLiveFrame(accountId), 2000);
    } catch(err) {
        if (box) box.innerHTML = `<p style="color:var(--danger);padding:30px;font-size:13px">启动失败: ${err.message}</p>`;
    }
}

async function fetchLiveFrame(accountId) {
    try {
        const r = await $get(`/accounts/${accountId}/login/live/frame`, {timeout: 20000});
        const box = document.getElementById('live-frame-box');
        if (!box) { stopLiveLogin(accountId); return; }
        if (r.status === 'starting') {
            // 后台还在启动浏览器，保持等待画面
            if (!box.querySelector('.spinner')) {
                box.innerHTML = `<div class="spinner" style="margin:60px auto"></div><p style="font-size:12px;color:var(--text-muted);margin-top:10px">浏览器启动中…</p>`;
            }
            return;
        }
        if (r.status === 'error') {
            box.innerHTML = `<p style="color:var(--danger);padding:30px;font-size:13px">启动失败: ${r.message}</p>`;
            stopLiveLogin(accountId);
            return;
        }
        if (r.frame_base64) {
            // 保存 viewport 尺寸供坐标换算
            window._liveViewportW = r.viewport_width || 1280;
            window._liveViewportH = r.viewport_height || 900;
            box.innerHTML = `<img id="live-screen-img" src="data:image/png;base64,${r.frame_base64}" 
                style="width:100%;border-radius:8px;cursor:crosshair;user-select:none" 
                onclick="liveScreenClick(event, ${accountId})"
                title="点击画面可远程操控浏览器">`;
            // 每隔5次轮询自动检查登录状态（扫码成功后页面会跳转，10秒检查一次）
            if (!window._liveCheckCount) window._liveCheckCount = 0;
            window._liveCheckCount++;
            if (window._liveCheckCount % 5 === 0 && _scanAccountId) {
                try {
                    const cr = await fetch(API + `/accounts/${_scanAccountId}/login/check`, { method: 'POST', headers: _authHeaders() });
                    const cd = await cr.json();
                    if (cd.logged_in) {
                        const platName = _scanPlatform === 'xiaohongshu' ? '小红书' :
                                        _scanPlatform === 'douyin' ? '抖音' :
                                        _scanPlatform === 'wechat_channel' ? '视频号' : '平台';
                        toast(`✅ ${platName}登录成功！正在自动保存 cookies …`, 'ok');
                        // 自动上传 cookies + localStorage/sessionStorage（会话仍活跃，可以读取）
                        try {
                            const up = await fetch(API + `/accounts/${_scanAccountId}/login/live/upload`, { method: 'POST', headers: _authHeaders() });
                            const upData = await up.json();
                            if (upData.success) {
                                toast(`✅ ${platName} cookies 已自动保存，可以发布`, 'ok');
                            } else {
                                toast(`⚠️ 登录成功，但保存 cookies 失败：${upData.message||'未知错误'}`, 'err');
                            }
                        } catch(e) {
                            toast('⚠️ 登录成功，但自动保存 cookies 失败，请手动点「上传 Cookies」', 'err');
                        }
                        // 抖音可能需要二次验证（短信/人脸），保留浏览器 session 不自动关闭
                        // 用户需要手动点「关闭会话」按钮，确保有充足时间完成验证
                        if (_scanPlatform === 'douyin') {
                            toast('💡 抖音可能需要短信验证，请保留此画面手动完成验证后再关闭', 'ok');
                            return;
                        }
                        stopLiveLogin(accountId);
                        closeM('modal-scan');
                        closeM('modal-login');
                        if (page === 'accounts') pgAccounts(document.getElementById('app'));
                        return;
                    }
                } catch(e) {}
            }
        }
    } catch(err) {
        // 404 = 无活跃会话（服务重启后），停止轮询
        if (err.message && err.message.includes('无活跃会话')) {
            if (_liveInterval) { clearInterval(_liveInterval); _liveInterval = null; }
            const box = document.getElementById('live-frame-box');
            if (box) box.innerHTML = `<p style="color:var(--warning);padding:30px;font-size:13px">会话已失效，请点「🔄 重新启动」</p>`;
        }
        // 其他错误静默，继续轮询
    }
}

async function stopLiveLogin(accountId) {
    if (_liveInterval) { clearInterval(_liveInterval); _liveInterval = null; }
    try {
        await $post(`/accounts/${accountId}/login/live/stop`, {});
        toast('会话已关闭', '');
    } catch(e) {}
}

// 触发抖音发布验证：在实时画面打开发布页并点发布，让短信验证弹窗出现
async function triggerVerify(accountId) {
    toast('正在打开发布页并触发验证，请稍候…', '');
    try {
        const r = await $post(`/accounts/${accountId}/login/live/trigger-verify`, {}, {timeout: 45000});
        if (r.verify_required) {
            toast('✅ 验证弹窗已出现！请在画面中点「获取验证码」，输入短信码后点「验证」', 'ok');
        } else {
            toast(r.message || '未检测到验证弹窗', '');
        }
    } catch(err) {
        toast('触发验证失败：' + (err.message || '未知错误'), 'err');
    }
}

// 实时登录交互：输入验证码、按键等
async function liveInteract(accountId, action, key) {
    const input = document.getElementById('live-input-text');
    const text = input ? input.value.trim() : '';
    
    if ((action === 'type' || action === 'fill') && !text) {
        toast('请先输入内容', 'err'); return;
    }
    
    const payload = { action };
    if (action === 'type' || action === 'fill') payload.text = text;
    if (action === 'press') payload.key = key || 'Enter';
    
    try {
        const r = await $post(`/accounts/${accountId}/login/live/interact`, payload, {timeout: 15000});
        if (r.status === 'ok') {
            toast(`✅ ${action === 'press' ? '按键' : '输入'}成功`, 'ok');
            if (input && (action === 'fill' || action === 'type')) input.value = '';
        } else {
            toast(`操作失败: ${r.message || ''}`, 'err');
        }
    } catch(e) {
        toast(`交互失败: ${e.message}`, 'err');
    }
}

// 远程点击控制：点击截图画面直接操控浏览器
async function liveScreenClick(event, accountId) {
    const img = event.target;
    if (!img || img.tagName !== 'IMG') return;
    
    // 计算点击位置相对于图片的比例
    const rect = img.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const clickY = event.clientY - rect.top;
    
    // 换算到实际 viewport 坐标
    const vpW = window._liveViewportW || 1280;
    const vpH = window._liveViewportH || 900;
    const realX = Math.round(clickX / rect.width * vpW);
    const realY = Math.round(clickY / rect.height * vpH);
    
    // 显示点击指示器
    showClickIndicator(event.clientX, event.clientY);
    
    try {
        const r = await $post(`/accounts/${accountId}/login/live/interact`, {
            action: 'click', x: realX, y: realY
        }, {timeout: 10000});
        if (r.status === 'ok') {
            // 点击成功，立即刷新一帧
            setTimeout(() => fetchLiveFrame(accountId), 500);
        } else {
            toast(`点击失败: ${r.message || ''}`, 'err');
        }
    } catch(e) {
        toast(`点击失败: ${e.message}`, 'err');
    }
}

// 点击位置视觉反馈
function showClickIndicator(x, y) {
    const dot = document.createElement('div');
    dot.style.cssText = `position:fixed;left:${x-8}px;top:${y-8}px;width:16px;height:16px;
        border-radius:50%;background:rgba(255,100,100,0.7);border:2px solid #fff;
        pointer-events:none;z-index:99999;transition:all 0.5s ease;`;
    document.body.appendChild(dot);
    setTimeout(() => { dot.style.transform = 'scale(2)'; dot.style.opacity = '0'; }, 50);
    setTimeout(() => dot.remove(), 600);
}

// 上传用户手动粘贴的 cookies
async function uploadPastedCookies(accountId) {
    const area = document.getElementById('cookies-paste-area');
    if (!area) return;
    const raw = (area.value || '').trim();
    if (!raw) { toast('请先粘贴 cookies 内容', 'err'); return; }

    let cookies;
    try {
        const parsed = JSON.parse(raw);
        // 兼容多种格式：数组、{cookies:[...]}, EditThisCookie 格式
        if (Array.isArray(parsed)) {
            cookies = parsed;
        } else if (parsed.cookies && Array.isArray(parsed.cookies)) {
            cookies = parsed.cookies;
        } else {
            toast('JSON 格式不对，需要是 cookies 数组或 {cookies:[...]}', 'err');
            return;
        }
    } catch(e) {
        toast('JSON 解析失败: ' + e.message, 'err');
        return;
    }
    if (!cookies.length) { toast('cookies 为空', 'err'); return; }

    try {
        const r = await $post(`/accounts/${accountId}/cookies/upload`, { cookies, origins: [] });
        if (r.success) {
            toast(`✅ 成功上传 ${r.cookies_count} 条 cookies！`, 'ok');
            area.value = '';
        } else {
            toast('上传失败: ' + (r.message || ''), 'err');
        }
    } catch(err) {
        toast('上传失败: ' + err.message, 'err');
    }
}

async function checkLoginStatus() {
    if (!_scanAccountId) {
        toast('请先点「获取二维码」或「扫码」', 'err');
        return;
    }
    try {
        const r = await fetch(API + `/accounts/${_scanAccountId}/login/check`, { method: 'POST', headers: _authHeaders() });
        const d = await r.json();
        if (d.logged_in) {
            const platName = _scanPlatform === 'xiaohongshu' ? '小红书' :
                            _scanPlatform === 'douyin' ? '抖音' :
                            _scanPlatform === 'wechat_channel' ? '视频号' : '平台';
            const extra = d.cookies_age_hours ? `cookies 已更新 ${d.cookies_age_hours}h` : '';
            toast(`✅ ${platName}登录有效！${extra}`, 'ok');
            // 关闭当前打开的登录/扫码弹窗
            closeM('modal-scan');
            closeM('modal-login');
            // 刷新账号缓存（确保任务编辑等弹窗能看到新绑定的账号）
            try { S.accounts = await $get('/accounts'); } catch(e) {}
            // 如果任务编辑弹窗正打开，刷新账号列表
            const taskAccList = document.getElementById('task-account-list');
            if (taskAccList && document.getElementById('modal-task')?.classList.contains('show')) {
                const curPlatform = document.querySelector('#form-task [name=platform]')?.value;
                const selIds = [...document.querySelectorAll('.task-acc-cb:checked')].map(cb => parseInt(cb.value));
                _fillTaskAccounts(curPlatform, selIds);
            }
            if (page === 'accounts') pgAccounts(document.getElementById('app'));
        } else {
            toast(d.message || '登录检查失败', 'err');
        }
    } catch(err) { toast(err.message, 'err'); }
}

// 聊天参数栏：比例联动分辨率
function updateImageParams() {
    // 选中比例时自动推荐分辨率
    const ratio = document.getElementById('chat-aspect-ratio')?.value;
    const resEl = document.getElementById('chat-resolution');
    if (!resEl) return;
    const resMap = {
        '1:1': '1024x1024',
        '3:4': '768x1024',
        '4:3': '1024x768',
        '9:16': '720x1280',
        '16:9': '1280x720',
    };
    if (resMap[ratio]) resEl.value = resMap[ratio];
}
// 比例变化时联动分辨率
document.getElementById('chat-aspect-ratio')?.addEventListener('change', function() {
    updateImageParams();
});

// 视频模型变化 → 联动 duration 选项（每个模型支持的时长不同）
async function updateVideoDurationOptions() {
    const modelSel = document.getElementById('chat-video-model');
    const durSel = document.getElementById('chat-video-duration');
    const resSel = document.getElementById('chat-video-resolution');
    const audioCb = document.getElementById('chat-video-audio');
    if (!modelSel || !durSel) return;
    const opt = modelSel.options[modelSel.selectedIndex];
    const modelKey = opt.value;
    const cur = parseInt(durSel.value) || 5;

    // 先尝试从API动态缓存获取
    const apiModels = await _fetchVideoModelConfigs();
    if (apiModels && apiModels[modelKey]) {
        _renderDurationSelect(durSel, apiModels[modelKey], cur);
    } else {
        // fallback: 从本地 data-durations 属性获取
        const allowed = (opt.dataset.durations || '5,10').split(',').map(Number);
        _renderDurationSelect(durSel, allowed, cur);
    }

    // 分辨率联动（按模型支持范围）
    if (resSel) {
        const resAllowed = (opt.dataset.resolutions || '720P,1080P').split(',');
        const curRes = resSel.value;
        resSel.innerHTML = '';
        resAllowed.forEach(r => {
            const o = document.createElement('option');
            o.value = r;
            const labels = {'720P':'720p (HD)','768P':'768p','1080P':'1080p (Full HD)','1K':'1K','2K':'2K','4K':'4K'};
            o.textContent = labels[r] || r;
            if (r === curRes) o.selected = true;
            resSel.appendChild(o);
        });
        if (!resAllowed.includes(curRes)) {
            resSel.value = resAllowed[0];
        }
    }

    // 配音开关联动：根据模型是否支持音画同出启用/禁用
    if (audioCb) {
        const modelName = modelKey.split('|')[0]; // e.g. "Kling"
        const audioSupportedModels = ['Kling','GV','OS','Hailuo','Vidu','PixVerse','VS'];
        const supported = audioSupportedModels.includes(modelName);
        audioCb.disabled = !supported;
        if (!supported) {
            audioCb.checked = false;
        } else if (!audioCb.checked) {
            audioCb.checked = true; // 支持的模型默认开启
        }
    }
}

// === 图生图 / 图生视频：上传参考图 ===
window._imgRefUrl = '';   // 图生图参考图远程 URL（兼容旧逻辑，取第一张）
window._vidRefUrl = '';   // 图生视频首帧 URL
window._chatRefUrls = window._chatRefUrls || [];  // 聊天框多张参考图 URL 数组

async function _uploadRefImage(file) {
    // 把文件 POST 到 /api/social/upload-image，返回可访问的远程 URL
    const fd = new FormData();
    fd.append('file', file);
    const h = {};
    const _tk = localStorage.getItem('hotai_token');
    if (_tk) h['Authorization'] = 'Bearer ' + _tk;
    try {
        const r = await fetch('/api/social/upload-image', { method: 'POST', body: fd, headers: h });
        if (r.status === 401) { _handle401(); return ''; }
        if (!r.ok) throw new Error('upload failed: ' + r.status);
        const j = await r.json();
        return j.remote_url || j.url || '';
    } catch(e) {
        if (window.toast) toast('图片上传失败: ' + e.message, 'err');
        return '';
    }
}

// === 聊天框参考图上传（兼容旧的单图 _imgRefUrl 和新的多图 _chatRefUrls） ===
async function onChatImgRefChange(input) {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    window._chatRefUrls = window._chatRefUrls || [];
    const nameEl = document.getElementById('chat-img-ref-name');
    const clearEl = document.getElementById('chat-img-ref-clear');
    clearEl.style.display = 'inline';
    nameEl.textContent = `上传中... (0/${files.length})`;
    if (window.toast) toast(`上传参考图…`, 'info');
    let done = 0;
    for (const f of files) {
        if (window._chatRefUrls.length >= 9) break;
        const url = await _uploadRefImage(f);
        if (url) {
            window._chatRefUrls.push(url);
        }
        done++;
        nameEl.textContent = `上传中... (${done}/${files.length})`;
    }
    // 兼容旧逻辑：同时设置 _imgRefUrl（取第一张）
    if (window._chatRefUrls.length > 0) {
        window._imgRefUrl = window._chatRefUrls[0];
    }
    nameEl.textContent = window._chatRefUrls.length >= 2
        ? `已附 ${window._chatRefUrls.length} 张参考图`
        : (files[0]?.name || '参考图就绪');
    if (window._chatRefUrls.length && window.toast) toast(`已附 ${window._chatRefUrls.length} 张参考图 → 图生图模式`, 'ok');
    renderChatRefPreview();
    input.value = '';
}
function clearChatImgRefs() {
    window._chatRefUrls = [];
    window._imgRefUrl = '';
    document.getElementById('chat-img-ref').value = '';
    document.getElementById('chat-img-ref-name').textContent = '';
    document.getElementById('chat-img-ref-clear').style.display = 'none';
    renderChatRefPreview();
}

// 兼容旧入口
async function onImgRefChange(input) { return onChatImgRefChange(input); }
function clearImgRef() { return clearChatImgRefs(); }
async function onVidRefChange(input) {
    const f = input.files[0]; if (!f) return;
    document.getElementById('chat-vid-ref-name').textContent = f.name;
    document.getElementById('chat-vid-ref-clear').style.display = 'inline';
    if (window.toast) toast('上传首帧图…', 'info');
    window._vidRefUrl = await _uploadRefImage(f);
    if (window._vidRefUrl) {
        if (window.toast) toast('首帧就绪 → 图生视频模式', 'ok');
    }
}
function clearVidRef() {
    window._vidRefUrl = '';
    document.getElementById('chat-vid-ref').value = '';
    document.getElementById('chat-vid-ref-name').textContent = '';
    document.getElementById('chat-vid-ref-clear').style.display = 'none';
}

function toggleChatAdvanced() {
    const el = document.getElementById('chat-advanced-params');
    if (!el) return;
    const show = el.style.display === 'none';
    el.style.display = show ? '' : 'none';
    const btn = document.getElementById('chat-advanced-toggle');
    if (btn) btn.textContent = show ? '⚙️ 收起' : '⚙️ 高级';
}

// 当前场景：image / video
window._chatScene = 'image';
function switchScene(scene) {
    window._chatScene = scene;
    const tImg = document.getElementById('scene-tab-image');
    const tVid = document.getElementById('scene-tab-video');
    const pImg = document.getElementById('scene-image-params');
    const pVid = document.getElementById('scene-video-params');
    const adv = document.getElementById('chat-advanced-params');
    if (scene === 'image') {
        tImg.classList.add('active'); tImg.style.background = 'linear-gradient(90deg,#ff6b35,#ff4d1a)'; tImg.style.color = 'white';
        tVid.classList.remove('active'); tVid.style.background = 'transparent'; tVid.style.color = 'var(--text-muted)';
        pImg.style.display = ''; pVid.style.display = 'none';
        // 更新输入框 placeholder
        const input = document.getElementById('chat-text');
        if (input) input.placeholder = '🎨 图文创作：写一条关于xxx的小红书笔记...';
    } else {
        tVid.classList.add('active'); tVid.style.background = 'linear-gradient(90deg,#ff6b35,#ff4d1a)'; tVid.style.color = 'white';
        tImg.classList.remove('active'); tImg.style.background = 'transparent'; tImg.style.color = 'var(--text-muted)';
        pVid.style.display = ''; pImg.style.display = 'none';
        if (adv) adv.style.display = 'none';
        const input = document.getElementById('chat-text');
        if (input) input.placeholder = '🎬 视频创作：生成一段xxx的短视频...';
        // 切到视频模式时联动时长选项
        updateVideoDurationOptions();
    }
}

render();
applyBranding();

// 填充用户信息（如果已登录）/ 显示登录注册按钮（匿名）
function refreshUserInfo() {
    const u = _AUTH_USER || {};
    const isLogged = isLoggedIn();
    const loggedInBox = document.getElementById('user-actions-loggedin');
    const anonBox = document.getElementById('user-actions-anon');
    const userInfo = document.getElementById('user-info');

    if (isLogged && u.username) {
        const nick = u.nickname || u.username || '-';
        const role = u.role || 'user';
        const roleLabel = role === 'admin' ? '👑 管理员' :
                          role === 'operator' ? '⚙️ 运营' :
                          '普通用户';
        const activeMark = u.is_active === false ? ' · ⏳ 待审批' : '';
        const ne = document.getElementById('user-nick'); if (ne) ne.textContent = nick;
        const re = document.getElementById('user-role'); if (re) re.textContent = roleLabel + activeMark;
        const ae = document.getElementById('user-avatar'); if (ae) ae.textContent = (nick[0]||'?').toUpperCase();
        if (userInfo) userInfo.style.display = 'flex';
        if (loggedInBox) loggedInBox.style.display = 'flex';
        if (anonBox) anonBox.style.display = 'none';
        // 侧边栏权限控制：非管理员隐藏后台管理
        const navAdmin = document.getElementById('nav-group-admin');
        if (navAdmin) {
            navAdmin.style.display = (role === 'admin') ? '' : 'none';
        }
        // 系统分组：所有登录用户可见（配置各自模型参数）
        const navSystem = document.getElementById('nav-group-system');
        if (navSystem) {
            navSystem.style.display = '';
        }
    } else {
        // 匿名访客
        const ne = document.getElementById('user-nick'); if (ne) ne.textContent = '游客访问';
        const re = document.getElementById('user-role'); if (re) re.textContent = '只读模式';
        const ae = document.getElementById('user-avatar'); if (ae) ae.textContent = '👤';
        if (userInfo) userInfo.style.display = 'flex';
        if (loggedInBox) loggedInBox.style.display = 'none';
        if (anonBox) anonBox.style.display = 'flex';
        // 匿名：隐藏系统分组和后台分组
        const navSystem = document.getElementById('nav-group-system');
        if (navSystem) navSystem.style.display = 'none';
        const navAdmin = document.getElementById('nav-group-admin');
        if (navAdmin) navAdmin.style.display = 'none';
    }
}
refreshUserInfo();
setTimeout(refreshUserInfo, 1500); // /auth/me 异步返回后再刷一次

// === 聊天助手 ===
const CHAT_STORAGE_KEY = 'hotai_chat_history_v1';
const CHAT_MSG_STORAGE_KEY = 'hotai_chat_messages_v1';
let _chatHistory = [];    // 给API用的简化历史（role/content）
let _chatMessages = [];   // 完整UI消息记录
let _chatBusy = false;

// 启动时从 localStorage 恢复
try {
    const savedHistory = localStorage.getItem(CHAT_STORAGE_KEY);
    if (savedHistory) _chatHistory = JSON.parse(savedHistory);
    const savedMsgs = localStorage.getItem(CHAT_MSG_STORAGE_KEY);
    if (savedMsgs) _chatMessages = JSON.parse(savedMsgs);
} catch(e) { _chatHistory = []; _chatMessages = []; }

function saveChatState() {
    try {
        // 最多保留 20 轮消息（避免localStorage超限）
        const tail = _chatHistory.slice(-20);
        const tailMsgs = _chatMessages.slice(-30);
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(tail));
        localStorage.setItem(CHAT_MSG_STORAGE_KEY, JSON.stringify(tailMsgs));
    } catch(e) {}
}

function clearChatHistory() {
    if (!confirm('确定清空聊天记录吗？')) return;
    _chatHistory = [];
    _chatMessages = [];
    localStorage.removeItem(CHAT_STORAGE_KEY);
    localStorage.removeItem(CHAT_MSG_STORAGE_KEY);
    restoreChatUI();
    toast('已清空', 'ok');
}

function restoreChatUI() {
    const body = document.getElementById('chat-body');
    if (!body) return;
    
    // 欢迎语
    const welcome = `<div class="chat-msg bot">你好呀！我是 HOT AI 热爱 创作助手 🔥<br>试试对我说：<br><br>• 写一篇关于失眠的小红书帖子<br>• 给我来一个关于美食探店的笔记<br>• 帮我做一个AI工具推荐的内容<br><br>或者直接聊天都行~</div>`;
    
    if (!_chatMessages.length) {
        body.innerHTML = welcome;
        return;
    }
    
    // 有历史记录：显示"继续上次对话"
    const lastTime = _chatMessages.length && _chatMessages[_chatMessages.length-1].time
        ? new Date(_chatMessages[_chatMessages.length-1].time).toLocaleString('zh-CN')
        : '';
    
    let html = `<div style="text-align:center;padding:10px;font-size:11px;color:var(--text-muted);border-bottom:1px dashed var(--border);margin-bottom:10px">
        <span>继续上次对话 · ${_chatMessages.length}条消息 ${lastTime?`· 最后 ${lastTime}`:''}</span><br>
        <button onclick="clearChatHistory()" style="margin-top:6px;background:transparent;color:var(--fire-1);border:1px solid var(--fire-1);padding:3px 10px;border-radius:12px;font-size:11px;cursor:pointer">🗑 清空历史</button>
    </div>`;
    
    _chatMessages.forEach(m => {
        if (m.type === 'user') {
            html += `<div class="chat-msg user">${escapeHtml(m.text)}</div>`;
        } else if (m.type === 'bot') {
            html += `<div class="chat-msg bot">${m.html || escapeHtml(m.text).replace(/\n/g, '<br>')}</div>`;
        } else if (m.type === 'raw_images' && Array.isArray(m.images)) {
            const grid = m.images.map((u, i) => {
                const url = (u || '').replace(/^.*\/generated-images\//,'/generated-images/');
                return `<div style="position:relative"><img src="${url}" style="width:100%;border-radius:8px;display:block" onerror="this.style.display='none'"><span style="position:absolute;top:6px;left:6px;background:rgba(0,0,0,0.6);color:#fff;font-size:11px;padding:2px 6px;border-radius:4px">图${i+1}</span></div>`;
            }).join('');
            const titleHtml = m.title ? `<div style="font-size:14px;font-weight:600;color:var(--text-primary);margin-top:10px">${escapeHtml(m.title)}</div>` : '';
            const bodySnippet = m.body ? m.body.replace(/\n/g,' ').substring(0,120) + (m.body.length>120?'...':'') : '';
            const bodyHtml = bodySnippet ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;line-height:1.5">${escapeHtml(bodySnippet)}</div>` : '';
            html += `<div class="chat-card">
                <div style="display:grid;grid-template-columns:repeat(${m.images.length<=1?1:2},1fr);gap:8px">${grid}</div>
                ${titleHtml}${bodyHtml}
                <div style="margin-top:8px;font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;align-items:center">
                    <span>🖼️ ${m.images.length}张图 + 📝 AI生成文案${m.content_id ? '' : ''}</span>
                    ${m.content_id ? `<a style="color:var(--accent);cursor:pointer;font-weight:500" onclick="editContent(${m.content_id})">编辑帖子 →</a>` : ''}
                </div>
            </div>`;
        } else if (m.type === 'card' && m.content) {
            const c = m.content;
            let mediaTag = '';
            // 优先显示视频
            if (c.video_url) {
                const vp = c.video_url;
                let vurl;
                if (vp.startsWith('http')) {
                    vurl = vp;
                } else {
                    const vi = vp.indexOf('/generated-images/');
                    vurl = vi >= 0 ? vp.substring(vi) : '/generated-images/' + vp.split('/').pop();
                }
                mediaTag = `<video src="${vurl}" controls preload="metadata" style="width:100%;border-radius:8px;margin-bottom:10px;background:#000;max-height:300px"></video>`;
            } else if (c.images && c.images.length) {
                const p = c.images[0];
                const i = p.indexOf('/generated-images/');
                const url = i >= 0 ? p.substring(i) : '/generated-images/' + p.split('/').pop();
                mediaTag = `<img src="${url}" style="width:100%;border-radius:8px;margin-bottom:10px" onerror="this.style.display='none'">`;
            }
            html += `<div class="chat-card">
                ${mediaTag}
                <h5>${escapeHtml(c.title)}</h5>
                <p>${escapeHtml((c.body||'').substring(0,200))}${(c.body||'').length>200?'...':''}</p>
                <div class="actions">
                    <button class="btn btn-sm btn-primary" onclick="previewContent(${c.id})">预览</button>
                    <button class="btn btn-sm btn-outline" onclick="editContent(${c.id})">编辑</button>
                    <button class="btn btn-sm btn-outline" style="color:var(--success);border-color:var(--success)" onclick="realPublish(${c.id})">发布</button>
                </div>
            </div>`;
        }
    });
    
    body.innerHTML = html;
    body.scrollTop = body.scrollHeight;
}

function escapeHtml(s) {
    if (!s) return '';
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function toggleChat() {
    const panel = document.getElementById('chat-panel');
    const wasHidden = !panel.classList.contains('show');
    panel.classList.toggle('show');
    if (wasHidden) {
        // 打开时默认全屏
        panel.classList.add('fullscreen');
        panel.classList.remove('mini');
        // 恢复UI
        restoreChatUI();
    } else {
        // 关闭时清除状态，下次打开仍默认全屏
        panel.classList.remove('fullscreen');
        panel.classList.remove('mini');
    }
}

function toggleChatMini() {
    const panel = document.getElementById('chat-panel');
    if (!panel) return;
    const btn = document.getElementById('chat-fs-btn');
    if (panel.classList.contains('mini')) {
        // 当前是缩小状态 → 恢复全屏
        panel.classList.remove('mini');
        panel.classList.add('fullscreen');
        if (btn) btn.title = '缩小 / 放大';
    } else {
        // 当前是全屏 → 缩小到右下角
        panel.classList.remove('fullscreen');
        panel.classList.add('mini');
        if (btn) btn.title = '放大';
    }
}

function sendQuick(txt) {
    document.getElementById('chat-text').value = txt;
    sendChat();
}

// === 聊天框：参考图预览条 ===
function renderChatRefPreview() {
    const preview = document.getElementById('chat-ref-preview');
    if (!window._chatRefUrls || !window._chatRefUrls.length) { preview.style.display='none'; preview.innerHTML=''; return; }
    preview.style.display = 'block';
    const thumbs = window._chatRefUrls.map((u, i) => {
        const display = (u || '').replace(/^.*\/generated-images\//,'/generated-images/').replace(/^.*\/media\//,'/media/');
        return `<span style="display:inline-flex;align-items:center;gap:4px;background:#fff;border:1px solid var(--border);border-radius:6px;padding:2px 6px;margin:2px;font-size:11px"><img src="${display}" style="width:20px;height:20px;object-fit:cover;border-radius:3px" onerror="this.style.display='none'"><span style="color:#666">图${i+1}</span><a style="color:#c33;cursor:pointer;text-decoration:none;margin-left:2px" onclick="removeChatRef(${i})">×</a></span>`;
    }).join('');
    preview.innerHTML = `<span style="color:var(--accent);font-weight:500">🖼️ 已附 ${window._chatRefUrls.length} 张参考图</span> ${thumbs} <a style="color:#999;font-size:11px;cursor:pointer;margin-left:6px" onclick="clearChatImgRefs()">全部移除</a>`;
}
function removeChatRef(i) {
    window._chatRefUrls.splice(i, 1);
    if (window._chatRefUrls.length > 0) {
        window._imgRefUrl = window._chatRefUrls[0];
    } else {
        window._imgRefUrl = '';
    }
    renderChatRefPreview();
    // 同步更新按钮旁文字
    const nameEl = document.getElementById('chat-img-ref-name');
    const clearEl = document.getElementById('chat-img-ref-clear');
    if (window._chatRefUrls.length >= 2) nameEl.textContent = `已附 ${window._chatRefUrls.length} 张参考图`;
    else if (window._chatRefUrls.length === 1) nameEl.textContent = '参考图就绪';
    else { nameEl.textContent = ''; clearEl.style.display = 'none'; }
}

async function sendChat() {
    if (_chatBusy) return;
    const inp = document.getElementById('chat-text');
    const msg = inp.value.trim();
    if (!msg) return;

    // 智能检测视频意图关键词，自动切换到视频场景（与后端 VIDEO_INTENT_KEYWORDS 保持同步）
    const _VIDEO_KWS = ['视频', '镜头', '运镜', '短视频', '视频号',
        '生成视频', '做视频', '拍视频', '一段视频', '做个视频', '拍一段', '视频脚本',
        '分镜头', '镜头画面',
        'BGM', 'bgm', '背景音乐', '声音：', '配音', '解说',
        '镜头1', '镜头2', '镜头3', '镜头4',
        '15秒', '30秒', '60秒', '电影级', '流畅运镜'];
    if (_VIDEO_KWS.some(kw => msg.includes(kw)) && window._chatScene !== 'video') {
        switchScene('video');
    }

    const body = document.getElementById('chat-body');
    const um = document.createElement('div');
    um.className = 'chat-msg user';
    um.textContent = msg;
    body.appendChild(um);
    inp.value = '';
    
    // 记录用户消息
    _chatMessages.push({type:'user', text:msg, time:Date.now()});

    const typing = document.createElement('div');
    typing.className = 'chat-typing';
    typing.innerHTML = '<span></span><span></span><span></span><div style="font-size:11px;color:var(--text-muted);margin-top:6px" id="chat-gen-tip">AI 正在生成中...</div>';
    body.appendChild(typing);
    body.scrollTop = body.scrollHeight;

    // 生成过程计时提示（VOD 出图需 1-3 分钟）
    let _tipSec = 0;
    const _tipTimer = setInterval(() => {
        _tipSec += 1;
        const tipEl = document.getElementById('chat-gen-tip');
        if (!tipEl) { clearInterval(_tipTimer); return; }
        if (_tipSec < 10) tipEl.textContent = 'AI 正在生成中...';
        else if (_tipSec < 30) tipEl.textContent = `正在生成文案... (${_tipSec}s)`;
        else if (window._chatScene === 'video') tipEl.textContent = `正在调用 VOD 模型生成视频，通常需要1-5分钟，请耐心等待... (${_tipSec}s)`;
        else if (_tipSec < 120) tipEl.textContent = `正在调用 VOD 模型生图，请耐心等待... (${_tipSec}s)`;
        else tipEl.textContent = `生成中，稍等片刻... (${Math.floor(_tipSec/60)}m${_tipSec%60}s)`;
    }, 1000);

    _chatBusy = true;
    try {
        const autoPublish = document.getElementById('chat-auto-publish')?.checked || false;
        const publishAllFlag = document.getElementById('chat-publish-all')?.checked || false;
        const scene = window._chatScene || 'image';
        const modelOpts = { content_type: scene === 'video' ? 'video' : 'image_text', generate_video: scene === 'video' };

        if (scene === 'image') {
            // 图文模式参数
            const imgModelVal = document.getElementById('chat-image-model')?.value || '';
            if (imgModelVal) { const [n,v] = imgModelVal.split('|'); modelOpts.image_model_name = n; modelOpts.image_model_version = v; }
            const resolution = document.getElementById('chat-resolution')?.value || '';
            const aspectRatio = document.getElementById('chat-aspect-ratio')?.value || '';
            const imageCount = parseInt(document.getElementById('chat-image-count')?.value || '1');
            const negativePrompt = document.getElementById('chat-negative-prompt')?.value || '';
            const seed = document.getElementById('chat-seed')?.value || '';
            const enhancePrompt = document.getElementById('chat-enhance-prompt')?.value || '';
            if (resolution) modelOpts.resolution = resolution;
            if (aspectRatio) modelOpts.aspect_ratio = aspectRatio;
            if (imageCount) modelOpts.image_count = imageCount;
            if (negativePrompt) modelOpts.negative_prompt = negativePrompt;
            if (seed) modelOpts.seed = parseInt(seed);
            if (enhancePrompt) modelOpts.enhance_prompt = enhancePrompt;
            // 图生图：附带参考图 URL
            if (window._imgRefUrl) modelOpts.image_ref_url = window._imgRefUrl;
            // 多张参考图（聊天框 📎 上传，原文直通生图场景）
            if (window._chatRefUrls && window._chatRefUrls.length > 0) {
                modelOpts.image_ref_urls = window._chatRefUrls.slice(0, 9);
                // 默认按 image-2 走（用户明确要求）
                if (!modelOpts.image_model_name) modelOpts.image_model_name = 'image-2';
            }
        } else {
            // 视频模式参数
            const vidModelVal = document.getElementById('chat-video-model')?.value || '';
            if (vidModelVal) { const [n,v] = vidModelVal.split('|'); modelOpts.video_model_name = n; modelOpts.video_model_version = v; }
            const vRatio = document.getElementById('chat-video-ratio')?.value || '';
            const vRes = document.getElementById('chat-video-resolution')?.value || '';
            const vDur = document.getElementById('chat-video-duration')?.value || '';
            const vQual = document.getElementById('chat-video-quality')?.value || '';
            if (vRatio) modelOpts.aspect_ratio = vRatio;
            if (vRes) modelOpts.video_resolution = vRes;
            if (vDur) modelOpts.duration = parseInt(vDur);
            if (vQual) modelOpts.quality = vQual;
            // 音画同出：读取配音开关
            const vAudio = document.getElementById('chat-video-audio');
            if (vAudio) modelOpts.audio_generation = vAudio.checked ? 'Enabled' : 'Disabled';
            modelOpts.image_count = 0;
            // 图生视频：附带首帧 URL
            if (window._vidRefUrl) modelOpts.video_ref_url = window._vidRefUrl;
        }
        // 附加聊天框选中的风格模板（若有）
        if (window._chatTemplateId) modelOpts.template_id = window._chatTemplateId;
        const r = await $post('/chat', { message: msg, history: _chatHistory, auto_publish: autoPublish, publish_all: publishAllFlag, ...modelOpts }, {timeout: 480000});
        clearInterval(_tipTimer);
        typing.remove();

        // template_selected → 记录到全局，下条创作自动带上
        if (r.type === 'template_selected' && r.template) {
            window._chatTemplateId = r.template.id;
            const tip = document.createElement('div');
            tip.className = 'chat-msg ai';
            tip.innerHTML = escapeHtml(r.reply || '已选中模板');
            body.appendChild(tip);
            // 同时显示一个角标
            const banner = document.createElement('div');
            banner.style.cssText = 'background:rgba(255,107,53,0.08);border:1px dashed var(--accent);border-radius:6px;padding:8px;margin:6px 0;font-size:12px;color:var(--accent);display:flex;justify-content:space-between;align-items:center';
            banner.innerHTML = `<span>🎨 当前模板：${escapeHtml(r.template.name)}（${PLAT_LABEL[r.template.platform]||r.template.platform}）</span><button onclick="window._chatTemplateId=null;this.parentElement.remove()" style="background:none;border:none;cursor:pointer;color:#999">取消</button>`;
            body.appendChild(banner);
            body.scrollTop = body.scrollHeight;
            _chatBusy = false;
            return;
        }

        if (r.type === 'raw_images' && Array.isArray(r.images)) {
            const card = document.createElement('div');
            card.className = 'chat-card';
            const grid = r.images.map((u, i) => {
                const url = (u || '').replace(/^.*\/generated-images\//,'/generated-images/');
                return `<div style="position:relative"><img src="${url}" style="width:100%;border-radius:8px;display:block" onerror="this.style.display='none'"><span style="position:absolute;top:6px;left:6px;background:rgba(0,0,0,0.6);color:#fff;font-size:11px;padding:2px 6px;border-radius:4px">图${i+1}</span></div>`;
            }).join('');
            const titleHtml = r.title ? `<div style="font-size:14px;font-weight:600;color:var(--text-primary);margin-top:10px">${escapeHtml(r.title)}</div>` : '';
            const bodySnippet = r.body ? r.body.replace(/\n/g,' ').substring(0,120) + (r.body.length>120?'...':'') : '';
            const bodyHtml = bodySnippet ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;line-height:1.5">${escapeHtml(bodySnippet)}</div>` : '';
            card.innerHTML = `
                <div style="display:grid;grid-template-columns:repeat(${r.images.length<=1?1:2},1fr);gap:8px">${grid}</div>
                ${titleHtml}${bodyHtml}
                <div style="margin-top:8px;font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;align-items:center">
                    <span>🖼️ ${r.images.length}张图 + 📝 AI生成文案 · ${escapeHtml(r.model||'image-2')} · 参考图${r.ref_count||0}张</span>
                    ${r.content_id ? `<a style="color:var(--accent);cursor:pointer;font-weight:500" onclick="editContent(${r.content_id})">编辑帖子 →</a>` : ''}
                </div>
            `;
            body.appendChild(card);
            _chatMessages.push({type:'raw_images', images:r.images, content_id:r.content_id, title:r.title||'', body:r.body||'', time:Date.now()});
            const bm = document.createElement('div');
            bm.className = 'chat-msg bot';
            bm.textContent = r.reply || '生图完成';
            body.appendChild(bm);
            // 用完即清空参考图（用户通常一组 prompt 用一次）
            window._chatRefUrls = [];
            window._imgRefUrl = '';
            renderChatRefPreview();
            document.getElementById('chat-img-ref-name').textContent = '';
            document.getElementById('chat-img-ref-clear').style.display = 'none';
            body.scrollTop = body.scrollHeight;
            saveChatState();
            _chatBusy = false;
            return;
        }

        if (r.type === 'content' && r.content) {
            const c = r.content;
            let mediaTag = '';
            if (c.video_url) {
                // 视频帖：展示视频播放器
                const vp = c.video_url;
                const vi = vp.indexOf('/generated-images/');
                const vurl = vi >= 0 ? vp.substring(vi) : (vp.startsWith('http') ? vp : '/generated-images/' + vp.split('/').pop());
                mediaTag = `<video src="${vurl}" controls autoplay muted loop playsinline style="width:100%;max-height:360px;border-radius:8px;background:#000;margin-bottom:10px"></video>`;
            } else if (c.images && c.images.length) {
                const p = c.images[0];
                const i = p.indexOf('/generated-images/');
                const url = i >= 0 ? p.substring(i) : '/generated-images/' + p.split('/').pop();
                mediaTag = `<img src="${url}" style="width:100%;border-radius:8px;margin-bottom:10px" onerror="this.style.display='none'">`;
            }
            const card = document.createElement('div');
            card.className = 'chat-card';
            card.innerHTML = `
                ${mediaTag}
                <h5>${escapeHtml(c.title)}</h5>
                <p>${escapeHtml((c.body||'').substring(0,200))}${(c.body||'').length>200?'...':''}</p>
                <div class="actions" style="flex-wrap:wrap;gap:6px">
                    <button class="btn btn-sm btn-primary" style="background:linear-gradient(90deg,var(--fire-1),var(--fire-3));border:none" onclick="publishAll(${c.id})">🚀 一键三端</button>
                    <button class="btn btn-sm btn-outline" onclick="previewContent(${c.id})">预览</button>
                    <button class="btn btn-sm btn-outline" onclick="editContent(${c.id})">编辑</button>
                    <button class="btn btn-sm btn-outline" style="color:var(--success);border-color:var(--success)" onclick="realPublish(${c.id})">发小红书</button>
                    <button class="btn btn-sm btn-outline" onclick="chatAction('publish_to',{content_id:${c.id},platform:'douyin'})">发抖音</button>
                    <button class="btn btn-sm btn-outline" onclick="chatAction('publish_to',{content_id:${c.id},platform:'wechat_channel'})">发视频号</button>
                    <button class="btn btn-sm btn-outline" onclick="chatRetitle(${c.id})">改标题</button>
                    <button class="btn btn-sm btn-outline" onclick="chatRewrite(${c.id})">再精炼</button>
                </div>
            `;
            body.appendChild(card);
            
            _chatMessages.push({type:'card', content:c, time:Date.now()});

            if (r.reply) {
                const bm = document.createElement('div');
                bm.className = 'chat-msg bot';
                bm.textContent = r.reply;
                body.appendChild(bm);
                _chatMessages.push({type:'bot', text:r.reply, time:Date.now()});
            }
            if (page === 'contents' || page === 'dashboard') render();

            // 如果勾选了"同时发三端"且本条是刚生成的内容（非修改回传），自动触发一键三端
            if (publishAllFlag && !r.modified && !r.auto_published) {
                setTimeout(() => publishAll(c.id), 800);
            }
        } else if (r.type === 'list' && r.items) {
            const listHtml = r.reply + '<br><br>' + r.items.map(it => `<span style="display:block;font-size:12px;color:var(--text-secondary);padding:4px 0">• [${statusTxt(it.status)}] ${escapeHtml(it.title)}</span>`).join('');
            const bm = document.createElement('div');
            bm.className = 'chat-msg bot';
            bm.innerHTML = listHtml;
            body.appendChild(bm);
            _chatMessages.push({type:'bot', text:r.reply, html:listHtml, time:Date.now()});
        } else {
            const replyHtml = (r.reply || '嗯嗯~').replace(/\n/g, '<br>');
            const bm = document.createElement('div');
            bm.className = 'chat-msg bot';
            bm.innerHTML = replyHtml;
            body.appendChild(bm);
            _chatMessages.push({type:'bot', text:r.reply, html:replyHtml, time:Date.now()});
        }

        _chatHistory.push({role: 'user', content: msg});
        _chatHistory.push({role: 'assistant', content: r.reply || ''});
        if (_chatHistory.length > 20) _chatHistory = _chatHistory.slice(-20);
        
        saveChatState();

    } catch(err) {
        clearInterval(_tipTimer);
        typing.remove();
        const em = document.createElement('div');
        em.className = 'chat-msg bot';
        const errMsg = (err && err.message) ? err.message.toLowerCase() : '';
        // 超时/网络中断：友情提示去内容管理查看（生成可能仍在后台进行）
        const isTimeout = errMsg.includes('timeout') || errMsg.includes('超时') ||
                          errMsg.includes('aborted') || errMsg.includes('network') ||
                          errMsg.includes('failed to fetch') || errMsg.includes('connection');
        if (isTimeout) {
            em.style.color = 'var(--fire-1)';
            em.innerHTML = '⏳ 生成时间较长，AI 仍在后台努力创作中～<br>请稍等 1-2 分钟，去 <a href="javascript:void(0)" onclick="nav(\'contents\')" style="color:var(--fire-1);text-decoration:underline">【内容管理】</a> 看看新生成的内容～';
        } else {
            em.style.color = 'var(--danger)';
            em.textContent = '出错了：' + err.message;
        }
        body.appendChild(em);
        body.scrollTop = body.scrollHeight;
    }
    body.scrollTop = body.scrollHeight;
    _chatBusy = false;
}

// 聊天卡片快捷操作：直接调用 /chat 的 action 分支
async function chatAction(action, payload) {
    if (_chatBusy) return;
    const body = document.getElementById('chat-body');
    const typing = document.createElement('div');
    typing.className = 'chat-typing';
    typing.innerHTML = '<span></span><span></span><span></span>';
    body.appendChild(typing);
    body.scrollTop = body.scrollHeight;
    _chatBusy = true;
    try {
        const r = await $post('/chat', { message: '', action, payload });
        typing.remove();
        const bm = document.createElement('div');
        bm.className = 'chat-msg bot';
        bm.innerHTML = (r.reply || '已处理').replace(/\n/g, '<br>');
        body.appendChild(bm);
        _chatMessages.push({type:'bot', text:r.reply||'', time:Date.now()});
        saveChatState();
    } catch(err) {
        typing.remove();
        const em = document.createElement('div');
        em.className = 'chat-msg bot';
        em.style.color = 'var(--danger)';
        em.textContent = '出错：' + err.message;
        body.appendChild(em);
    }
    body.scrollTop = body.scrollHeight;
    _chatBusy = false;
}

function chatRetitle(contentId) {
    const v = prompt('新标题（小红书≤20字）', '');
    if (!v || !v.trim()) return;
    chatAction('set_title', { content_id: contentId, value: v.trim() });
}

function chatRewrite(contentId) {
    const v = prompt('怎么改？（如：再短一点 / 更治愈 / 更有梗）', '再精炼一些，更口语化');
    if (!v || !v.trim()) return;
    chatAction('rewrite_body', { content_id: contentId, instruction: v.trim() });
}

/* ============================================================
 * 无限画布 Infinite Canvas + AI 问答式制作流程向导
 * ============================================================ */
const CV = {
    scale: 1, tx: 0, ty: 0,        // 视口变换（world→screen）
    nodes: [], seq: 0,             // 画布节点
    selected: null,
    // 拖拽状态
    panning: false, draggingNode: null, resizingNode: null,
    lastX: 0, lastY: 0, _rw: 0, _rh: 0,
    tool: (localStorage.getItem('hotai_cv_tool') || 'hand'),  // hand=手抓平移 / pointer=箭头选择
    _spacePan: false,             // 按住空格临时平移
    // 向导状态
    flow: null, step: 0, answers: {}, busy: false,
    _placeX: 40, _placeY: 40,      // 下一个节点放置位置（world 坐标）
    pid: null,                     // 当前项目 id（null=项目主页）
    _saveTimer: null,              // 防抖保存计时器
    // 生成模型配置（可持久化随项目）
    models: { image: 'OG|image2_high', video: 'Kling|3.0' },
    // 分组：{id, nodeIds:[], collapsed?}；框选临时状态
    groups: [], _sel: new Set(), _marquee: null, _groupDrag: null,
    // 创作向导会话历史（接后台 VOD 生文模型，多轮上下文 + 持久化）
    chat: [],           // [{role:'user'|'assistant', content, at}]
    tray: [],           // 剪辑篮：从画布点选进来的素材 [{nid, type, url, title}]
};

// 生成模型选项（与 Studio 页保持一致，供画布模型下拉复用）
const CV_IMAGE_MODELS = [
    { g: '⭐ 推荐（OG image-2）', items: [
        ['OG|image2_high', 'OG 高清'], ['OG|image2_medium', 'OG 标准'], ['OG|image2_low', 'OG 流畅'] ] },
    { g: '🎨 专业模型', items: [
        ['Hunyuan|3.0', '混元 3.0'], ['Hunyuan|2.5', '混元 2.5'],
        ['GG|image_3.0', 'GG 3.0'], ['GG|image_2.0', 'GG 2.0'],
        ['SI|5.0-lite', 'SI 5.0-lite'], ['SI|4.5', 'SI 4.5'],
        ['Qwen|image_2', '通义万相'], ['Kling|yin', '可灵艺术'],
        ['Vidu|q2', 'Vidu q2'], ['Jimeng|4.0', '即梦 4.0'], ['Jimeng|3.0pro', '即梦 3.0 Pro'],
        ['MJ|v8.1', 'Midjourney v8.1'], ['MJ|v7', 'Midjourney v7'] ] },
];
const CV_VIDEO_MODELS = [
    ['Kling|3.0', '可灵 3.0'], ['Kling|3.0-turbo', '可灵 3.0-turbo'],
    ['VS|2.0', '🔊 VS 2.0（音画同出）'], ['VS|2.0-fast', '🔊 VS 2.0-fast（音画同出）'],
    ['Vidu|q3-pro', 'Vidu q3-pro'], ['Hailuo|2.3', '海螺 2.3'],
    ['GV|3.1', 'GV 3.1'], ['Hunyuan|1.5', '混元 1.5'],
];
// 支持音画同出（带声音）的视频模型
const CV_AUDIO_MODELS = new Set(['Kling|3.0', 'Kling|3.0-turbo', 'GV|3.1', 'Hailuo|2.3', 'Vidu|q3-pro', 'VS|2.0', 'VS|2.0-fast']);

// ============ 项目数据层（项目记忆 · localStorage 持久化）============
const CVP = {
    KEY: 'hotai_canvas_projects',
    _uid() { try { return (JSON.parse(localStorage.getItem('hotai_user')||'{}').id) || 'anon'; } catch(e){ return 'anon'; } },
    _storeKey() { return this.KEY + '_' + this._uid(); },   // 按用户隔离项目
    list() {
        try { return JSON.parse(localStorage.getItem(this._storeKey()) || '[]'); } catch(e){ return []; }
    },
    _saveAll(arr) {
        try { localStorage.setItem(this._storeKey(), JSON.stringify(arr)); } catch(e){ console.warn('项目保存失败', e); }
    },
    get(id) { return this.list().find(p => p.id === id) || null; },
    create(name, type) {
        const arr = this.list();
        const now = Date.now();
        const p = {
            id: 'p_' + now + '_' + Math.random().toString(36).slice(2, 7),
            name: name || '未命名项目',
            type: type || 'free',
            cover: '',
            nodes: [], seq: 0,
            view: { scale: 1, tx: 0, ty: 0 },
            place: { x: 40, y: 40 },
            answers: {}, flow: null,
            assets: [],            // 项目素材库
            models: { image: 'OG|image2_high', video: 'Kling|3.0' },  // 生成模型偏好
            groups: [],            // 节点分组
            script: '',            // 漫剧剧本文本
            heroUrl: '',           // 主角定妆图 URL（角色一致性锚点）
            chat: [],              // 创作向导会话历史（多轮）
            createdAt: now, updatedAt: now
        };
        arr.unshift(p);
        this._saveAll(arr);
        return p;
    },
    update(id, patch) {
        const arr = this.list();
        const i = arr.findIndex(p => p.id === id);
        if (i < 0) return null;
        arr[i] = Object.assign(arr[i], patch, { updatedAt: Date.now() });
        this._saveAll(arr);
        return arr[i];
    },
    remove(id) {
        this._saveAll(this.list().filter(p => p.id !== id));
    },
    rename(id, name) { return this.update(id, { name }); }
};

// 把当前 CV 状态快照写回当前项目（防抖）
function cvPersist(immediate) {
    if (!CV.pid) return;
    const doSave = () => {
        const cover = (CV.nodes.find(n => n.type === 'image' && n.url) || {}).url || '';
        CVP.update(CV.pid, {
            nodes: CV.nodes.map(n => ({
                id: n.id, type: n.type, x: n.x, y: n.y, w: n.w, h: n.h,
                title: n.title, badge: n.badge, url: n.url, text: n.text,
                _prompt: n._prompt, _flowName: n._flowName, _srcUrl: n._srcUrl, gid: n.gid,
                _refUrls: n._refUrls, _resolution: n._resolution, _vidCfg: n._vidCfg,
                _variants: n._variants, _variantIdx: n._variantIdx
            })),
            seq: CV.seq,
            view: { scale: CV.scale, tx: CV.tx, ty: CV.ty },
            place: { x: CV._placeX, y: CV._placeY },
            answers: CV.answers, flow: CV.flow,
            models: CV.models, groups: CV.groups,
            chat: (CV.chat || []).slice(-60),
            cover
        });
    };
    if (immediate) { clearTimeout(CV._saveTimer); doSave(); return; }
    clearTimeout(CV._saveTimer);
    CV._saveTimer = setTimeout(doSave, 600);
}

// ---- 三大制作流程定义 ----
const CV_FLOWS = {
    comic: {
        name: '漫剧', icon: '🎬', badge: '漫剧',
        desc: '分镜漫画 / 短剧',
        staged: true,   // 分阶段：先剧本+主角图，再分镜
        steps: [
            { key: 'theme',  q: '我们来做一部漫剧！先告诉我这部漫剧的主题或故事梗概是什么？', ph: '例：都市女孩意外获得读心术后的一天' },
            { key: 'style',  q: '喜欢什么画风？', opts: ['日系动漫','国风古韵','美漫厚涂','赛博朋克','治愈水彩','写实电影感'] },
            { key: 'role',   q: '主角长什么样？描述外形特征（发型、服装、气质等），我会先生成主角定妆图，后续分镜都保持这个形象。', ph: '例：黑长直短发少女，白色连衣裙，清冷气质' },
            { key: 'panels', q: '这部漫剧要几个分镜画面？', opts: ['4 格','6 格','9 格'] },
        ],
        styleMap: { '日系动漫':'anime style, cel shading', '国风古韵':'chinese ancient style, gufeng', '美漫厚涂':'american comic, thick paint', '赛博朋克':'cyberpunk neon', '治愈水彩':'healing watercolor', '写实电影感':'cinematic photorealistic' },
        // 主角定妆图 prompt
        heroPrompt(a) {
            const st = this.styleMap[a.style] || a.style || 'anime style';
            return `character reference sheet, full body portrait of main character: ${a.role}. ${st}, clean background, character design, consistent, high detail, front view`;
        },
        // 用主角图 + 剧本生成分镜 prompts
        buildPanels(a, scriptShots) {
            const n = parseInt(a.panels) || 4;
            const st = this.styleMap[a.style] || a.style || 'anime style';
            const arr = [];
            for (let i = 1; i <= n; i++) {
                const shot = (scriptShots && scriptShots[i - 1]) ? scriptShots[i - 1] : '';
                arr.push({
                    label: `分镜 ${i}`,
                    prompt: `comic panel ${i} of ${n}, ${shot ? 'scene: ' + shot + '. ' : ''}story: ${a.theme}. main character (keep consistent with reference): ${a.role}. ${st}, dynamic composition, storytelling, high detail`,
                    w: 320, h: 320
                });
            }
            return arr;
        }
    },
    ad: {
        name: '广告', icon: '📢', badge: '广告',
        desc: '产品广告主视觉',
        steps: [
            { key: 'product', q: '来做一支广告主视觉！你要推广的产品/品牌是什么？', ph: '例：某国产气泡水，主打0糖0卡' },
            { key: 'audience', q: '目标人群是谁？', opts: ['年轻女性','职场白领','Z世代学生','宝妈群体','中高端商务','运动健身人群'] },
            { key: 'tone', q: '想要什么调性的视觉？', opts: ['高级简约','活力潮流','温馨治愈','科技未来','奢华质感','清新自然'] },
            { key: 'scene', q: '希望画面呈现什么场景或卖点？', ph: '例：夏日海边，冰爽气泡感，产品居中特写' },
        ],
        buildPrompts(a) {
            const toneMap = { '高级简约':'minimalist premium','活力潮流':'vibrant trendy','温馨治愈':'warm healing','科技未来':'futuristic tech','奢华质感':'luxury texture','清新自然':'fresh natural' };
            const t = toneMap[a.tone] || a.tone;
            return [
                { label: '主视觉 KV', prompt: `advertising key visual poster for ${a.product}, target: ${a.audience}, ${t} style, scene: ${a.scene}, product hero shot, commercial photography, studio lighting, 4k`, w: 340, h: 440 },
                { label: '横版 Banner', prompt: `wide banner ad for ${a.product}, ${t} style, ${a.scene}, product centered, clean copy space, commercial`, w: 460, h: 240 },
                { label: '方形社媒图', prompt: `social media square ad for ${a.product}, ${t}, ${a.scene}, eye-catching, ${a.audience} audience`, w: 320, h: 320 },
            ];
        }
    },
    detail: {
        name: '电商详情页', icon: '🛒', badge: '详情页',
        desc: '商品详情长图',
        steps: [
            { key: 'product', q: '来做电商详情页！请告诉我商品名称和核心卖点。', ph: '例：真丝睡衣，100%桑蚕丝，亲肤透气' },
            { key: 'category', q: '商品属于哪个品类？', opts: ['服饰鞋包','美妆护肤','食品饮料','数码家电','家居日用','母婴玩具'] },
            { key: 'style', q: '详情页想要什么风格？', opts: ['简约高级','小清新','国潮','轻奢','科技感','暖色种草'] },
            { key: 'points', q: '有哪些卖点模块要展示？（用逗号分隔）', ph: '例：材质说明,细节工艺,尺码对比,使用场景' },
        ],
        buildPrompts(a) {
            const styleMap = { '简约高级':'minimalist premium','小清新':'fresh light','国潮':'chinese trendy guochao','轻奢':'light luxury','科技感':'tech style','暖色种草':'warm cozy' };
            const st = styleMap[a.style] || a.style;
            const pts = (a.points || '产品展示,细节特写,使用场景').split(/[,，、]/).map(s => s.trim()).filter(Boolean);
            const arr = [
                { label: '首屏主图', prompt: `e-commerce product detail page hero banner, ${a.product}, ${a.category}, ${st} style, product photography, clean background, vertical composition`, w: 300, h: 400 },
            ];
            pts.slice(0, 5).forEach((p, i) => {
                arr.push({ label: `卖点·${p}`, prompt: `e-commerce detail section showing "${p}" of ${a.product}, ${a.category}, ${st} style, product close-up, marketing visual`, w: 300, h: 340 });
            });
            return arr;
        }
    }
};

// 画布入口：分流到「项目主页」或「项目工作区」
async function pgCanvas(el) {
    if (CV.pid && CVP.get(CV.pid)) {
        cvRenderWorkspace(el);
    } else {
        CV.pid = null;
        cvRenderHome(el);
    }
}

// ---------- 项目主页 ----------
function cvRenderHome(el) {
    const projects = CVP.list();
    const typeMap = { comic: '🎬 漫剧', ad: '📢 广告', detail: '🛒 详情页', free: '🎨 自由创作' };
    el.innerHTML = `
    <div class="cvh-wrap">
        <div class="cvh-head">
            <div style="display:flex;align-items:center;gap:14px">
                <button class="cv-back cv-home-btn" onclick="cvGoDashboard()" title="返回工作台首页">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>
                    首页
                </button>
                <div>
                    <h2>创作项目</h2>
                    <p>每个项目是一个独立的创作空间，自动保存进度与素材</p>
                </div>
            </div>
            <button class="cvh-new-btn" onclick="cvNewProjectDialog()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                创建项目
            </button>
        </div>
        <div class="cvh-grid" id="cvh-grid">
            ${projects.length ? projects.map(p => `
                <div class="cvh-card" onclick="cvOpenProject('${p.id}')">
                    <div class="cvh-cover">
                        ${p.cover ? `<img src="${p.cover}" loading="lazy">` : `<div class="cvh-cover-ph">${(typeMap[p.type]||'🎨').split(' ')[0]}</div>`}
                        <span class="cvh-type">${typeMap[p.type] || '🎨 自由'}</span>
                    </div>
                    <div class="cvh-meta">
                        <div class="cvh-name" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</div>
                        <div class="cvh-sub">${(p.nodes||[]).length} 个画面 · ${cvTimeAgo(p.updatedAt)}</div>
                    </div>
                    <div class="cvh-ops" onclick="event.stopPropagation()">
                        <button onclick="cvRenameProject('${p.id}')" title="重命名">✎</button>
                        <button onclick="cvDeleteProject('${p.id}')" title="删除">🗑</button>
                    </div>
                </div>`).join('') : `
                <div class="cvh-blank" onclick="cvNewProjectDialog()">
                    <div class="ic">✨</div>
                    <h3>还没有项目</h3>
                    <p>点这里创建你的第一个创作空间</p>
                </div>`}
        </div>
    </div>`;
}

function cvTimeAgo(ts) {
    if (!ts) return '';
    const d = Date.now() - ts, m = 60000, h = 3600000, day = 86400000;
    if (d < m) return '刚刚';
    if (d < h) return Math.floor(d/m) + ' 分钟前';
    if (d < day) return Math.floor(d/h) + ' 小时前';
    if (d < day*30) return Math.floor(d/day) + ' 天前';
    return new Date(ts).toLocaleDateString('zh-CN');
}

function cvNewProjectDialog() {
    const types = [
        { k: 'free', ic: '🎨', nm: '自由创作', ds: '空白画布，自由发挥' },
        { k: 'comic', ic: '🎬', nm: '漫剧', ds: '分镜漫画 / 短剧' },
        { k: 'ad', ic: '📢', nm: '广告', ds: '产品广告主视觉' },
        { k: 'detail', ic: '🛒', nm: '电商详情页', ds: '商品详情长图' },
    ];
    const m = document.createElement('div');
    m.className = 'cv-modal';
    m.id = 'cv-new-modal';
    m.innerHTML = `
        <div class="cv-modal-box">
            <div class="cv-modal-head">
                <h3>创建新项目</h3>
                <button onclick="document.getElementById('cv-new-modal').remove()">×</button>
            </div>
            <label class="cv-modal-label">项目名称</label>
            <input id="cv-np-name" class="cv-modal-input" placeholder="例：夏日气泡水广告" maxlength="40" autofocus>
            <label class="cv-modal-label">项目类型</label>
            <div class="cv-type-grid" id="cv-np-types">
                ${types.map((t,i) => `
                    <div class="cv-type-card ${i===0?'sel':''}" data-type="${t.k}" onclick="cvSelectType(this)">
                        <div class="ic">${t.ic}</div>
                        <div class="nm">${t.nm}</div>
                        <div class="ds">${t.ds}</div>
                    </div>`).join('')}
            </div>
            <div class="cv-modal-foot">
                <button class="cv-btn-ghost" onclick="document.getElementById('cv-new-modal').remove()">取消</button>
                <button class="cv-btn-primary" onclick="cvConfirmNewProject()">创建并进入</button>
            </div>
        </div>`;
    document.body.appendChild(m);
    m.onclick = (e) => { if (e.target === m) m.remove(); };
    setTimeout(() => document.getElementById('cv-np-name')?.focus(), 50);
    document.getElementById('cv-np-name').onkeydown = (e) => { if (e.key === 'Enter') cvConfirmNewProject(); };
}

function cvSelectType(card) {
    document.querySelectorAll('#cv-np-types .cv-type-card').forEach(c => c.classList.remove('sel'));
    card.classList.add('sel');
}

function cvConfirmNewProject() {
    const name = document.getElementById('cv-np-name').value.trim() || '未命名项目';
    const type = document.querySelector('#cv-np-types .cv-type-card.sel')?.dataset.type || 'free';
    const p = CVP.create(name, type);
    document.getElementById('cv-new-modal')?.remove();
    cvOpenProject(p.id);
}

function cvOpenProject(id) {
    const p = CVP.get(id);
    if (!p) return;
    CV.pid = id;
    // 载入项目快照到运行时状态
    CV.nodes = (p.nodes || []).map(n => Object.assign({}, n));
    CV.seq = p.seq || CV.nodes.reduce((mx, n) => Math.max(mx, n.id || 0), 0);
    CV.scale = p.view?.scale || 1; CV.tx = p.view?.tx || 0; CV.ty = p.view?.ty || 0;
    CV._placeX = p.place?.x || 40; CV._placeY = p.place?.y || 40;
    CV.answers = p.answers || {}; CV.flow = null;
    CV.models = Object.assign({ image: 'OG|image2_high', video: 'Kling|3.0' }, p.models || {});
    CV.groups = (p.groups || []).map(g => Object.assign({}, g));
    CV.chat = Array.isArray(p.chat) ? p.chat.slice() : [];
    CV.tray = [];
    CV._sel = new Set();
    CV.selected = null; CV.busy = false;
    const el = document.getElementById('app');
    cvRenderWorkspace(el, p);
}

function cvRenameProject(id) {
    const p = CVP.get(id);
    if (!p) return;
    const name = prompt('项目名称', p.name);
    if (name && name.trim()) { CVP.rename(id, name.trim()); cvRenderHome(document.getElementById('app')); }
}

function cvDeleteProject(id) {
    const p = CVP.get(id);
    if (!p) return;
    if (!confirm(`确定删除项目「${p.name}」？此操作不可恢复。`)) return;
    CVP.remove(id);
    cvRenderHome(document.getElementById('app'));
}

function cvBackHome() {
    cvPersist(true);
    CV.pid = null;
    cvRenderHome(document.getElementById('app'));
}

// 返回工作台首页（仪表盘）；若在项目内先保存进度
function cvGoDashboard() {
    try { if (CV.pid) cvPersist(true); } catch(e){}
    go('dashboard');
}

// ---------- 项目工作区 ----------
function cvRenderWorkspace(el, proj) {
    const p = proj || CVP.get(CV.pid);
    if (!p) { cvBackHome(); return; }
    el.innerHTML = `
    <div class="cv-wrap">
        <div class="cv-topbar">
            <button class="cv-back cv-home-btn" onclick="cvGoDashboard()" title="返回工作台首页">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>
                首页
            </button>
            <button class="cv-back" onclick="cvBackHome()" title="返回项目主页">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                项目
            </button>
            <input class="cv-proj-name" id="cv-proj-name" value="${escapeHtml(p.name)}" onchange="cvOnRenameInline(this.value)" title="点击编辑项目名">
            <span class="cv-save-state" id="cv-save-state">已保存</span>
            <div style="flex:1"></div>
            <button class="cv-asset-toggle" onclick="cvToggleAssets()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                素材库 <span id="cv-asset-count">${(p.assets||[]).length}</span>
            </button>
        </div>
        <div class="cv-main">
            <div class="cv-stage" id="cv-stage">
                <div class="cv-world" id="cv-world"></div>
                <div class="cv-empty" id="cv-empty">
                    <h3>${escapeHtml(p.name)}</h3>
                    <p>右侧跟 AI 一步步生成 → 结果自动落到画布 · 或从素材库添加</p>
                    <p style="margin-top:6px;opacity:0.7">滚轮缩放 · ✋抓手拖拽平移 / ➤箭头点选编辑（H/V 切换，按住空格临时平移）· 卡片可拖动/右下角拉伸 · Shift+拖拽框选成组</p>
                </div>
                <div class="cv-toolbar">
                    <button id="cv-tool-hand" class="cv-tool-btn" onclick="cvSetTool('hand')" title="抓手：拖拽平移画布（H）">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 0 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>
                    </button>
                    <button id="cv-tool-pointer" class="cv-tool-btn" onclick="cvSetTool('pointer')" title="箭头：点击素材选中 / 拉伸 / 编辑（V）">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="m13 13 6 6"/></svg>
                    </button>
                    <div class="sep"></div>
                    <button onclick="cvZoom(-0.1)" title="缩小">−</button>
                    <span class="cv-zoom-val" id="cv-zoom-val">100%</span>
                    <button onclick="cvZoom(0.1)" title="放大">+</button>
                    <div class="sep"></div>
                    <button onclick="cvFit()" title="适应画布">⊡</button>
                    <button onclick="cvReset()" title="重置视图">⟳</button>
                    <div class="sep"></div>
                    <button onclick="cvClear()" title="清空画布">🗑️</button>
                </div>
            </div>
            <div class="cv-assets" id="cv-assets">
                <div class="cv-assets-head">
                    <h4>📦 项目素材库</h4>
                    <button onclick="cvToggleAssets()" title="收起">×</button>
                </div>
                <div class="cv-assets-body" id="cv-assets-body"></div>
            </div>
            <div class="cv-guide">
                <div class="cv-guide-head">
                    <div class="avatar">🔥</div>
                    <div style="flex:1">
                        <h4>AI 创作向导</h4>
                        <p id="cv-guide-sub">选择一个制作流程开始</p>
                    </div>
                    <button class="cv-restart" onclick="cvRestart()">重新开始</button>
                </div>
                <div class="cv-steps" id="cv-steps" style="display:none"></div>
                <div class="cv-guide-body" id="cv-guide-body"></div>
                <div class="cv-tray" id="cv-tray" style="display:none">
                    <!-- cvRenderTray 接管显隐；空态显示引导，非空显示缩略图 -->
                    <div class="cv-tray-head">
                        <span class="cv-tray-title">🎬 剪辑篮 <b id="cv-tray-count">0</b></span>
                        <button class="cv-tray-clear" onclick="cvTrayClear()" title="清空剪辑篮">清空</button>
                        <button class="cv-tray-fold" onclick="cvTrayToggleFold()" title="收起/展开">▾</button>
                    </div>
                    <div class="cv-tray-body" id="cv-tray-body"></div>
                    <div class="cv-tray-acts" id="cv-tray-acts"></div>
                </div>
                <div class="cv-model-bar" id="cv-model-bar">
                    <label>🖼️
                        <select id="cv-model-image" onchange="cvSetModel('image', this.value)">
                            ${CV_IMAGE_MODELS.map(grp => `<optgroup label="${grp.g}">${grp.items.map(([v, n]) => `<option value="${v}" ${v === CV.models.image ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')}
                        </select>
                    </label>
                    <label>🎬
                        <select id="cv-model-video" onchange="cvSetModel('video', this.value)">
                            ${CV_VIDEO_MODELS.map(([v, n]) => `<option value="${v}" ${v === CV.models.video ? 'selected' : ''}>${n}</option>`).join('')}
                        </select>
                    </label>
                </div>
                <div class="cv-guide-input" id="cv-guide-input" style="display:flex">
                    <textarea id="cv-input" rows="1" placeholder="描述你想创作的内容，或直接提问…" onkeydown="cvInputKey(event)" oninput="cvAutoGrow(this)"></textarea>
                    <button class="cv-send" id="cv-send" onclick="cvSubmitInput()">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                    </button>
                </div>
            </div>
        </div>
    </div>`;

    cvBindStage();
    // 重绘已有节点
    CV.nodes.forEach(n => cvRenderNode(n));
    cvRenderGroups();
    if (CV.nodes.length) { document.getElementById('cv-empty').style.display = 'none'; }
    cvApplyTransform();
    cvRenderAssets();
    cvRenderTray();
    // 已有会话历史 → 重放对话，衔接上次进度；否则开新的对话/流程
    if (Array.isArray(CV.chat) && CV.chat.length) {
        cvReplayChat();
    } else {
        const autoFlow = ['comic','ad','detail'].includes(p.type) ? p.type : null;
        cvRestart(autoFlow);
    }
}

// 重放已保存的会话历史（刷新/重进项目后衔接上次对话）
function cvReplayChat() {
    CV.flow = null; CV.step = 0; CV.busy = false;
    document.getElementById('cv-steps').style.display = 'none';
    const inputWrap = document.getElementById('cv-guide-input');
    if (inputWrap) inputWrap.style.display = 'flex';
    document.getElementById('cv-guide-sub').textContent = '💬 对话式创作';
    const body = document.getElementById('cv-guide-body');
    body.innerHTML = '';
    const inp = document.getElementById('cv-input');
    if (inp) inp.placeholder = '描述你想创作的内容，或直接提问…';
    (CV.chat || []).forEach(m => {
        const el = document.createElement('div');
        el.className = 'cv-msg ' + (m.role === 'user' ? 'me' : 'bot');
        el.innerHTML = `<div class="bubble">${cvMdInline(m.content)}</div>`;
        body.appendChild(el);
    });
    cvScrollGuide();
    setTimeout(() => document.getElementById('cv-input')?.focus(), 120);
}

function cvOnRenameInline(v) {
    if (!CV.pid) return;
    const name = (v || '').trim() || '未命名项目';
    CVP.rename(CV.pid, name);
    cvFlashSaved();
}

function cvFlashSaved() {
    const el = document.getElementById('cv-save-state');
    if (!el) return;
    el.textContent = '已保存'; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1200);
}

// ---------- 画布视口引擎 ----------
function cvBindStage() {
    const stage = document.getElementById('cv-stage');
    if (!stage) return;

    stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const delta = -e.deltaY * 0.0015;
        cvZoomAt(mx, my, delta);
    }, { passive: false });

    stage.addEventListener('mousedown', (e) => {
        if (e.target.closest('.cv-node')) return; // 节点自己处理
        if (e.target.closest('.cv-group-label') || e.target.closest('.cv-group-handle')) return; // 分组自己处理
        // 空白处：抓手模式=平移，箭头模式=框选；按住空格 → 任何模式都临时平移；Shift → 强制框选
        const wantPan = CV._spacePan || (CV.tool === 'hand' && !e.shiftKey);
        if (!wantPan) {
            const rect = stage.getBoundingClientRect();
            const wx = (e.clientX - rect.left - CV.tx) / CV.scale;
            const wy = (e.clientY - rect.top - CV.ty) / CV.scale;
            CV._marquee = { x0: wx, y0: wy, x1: wx, y1: wy };
            CV._sel = new Set();
            cvRenderMarquee();
            cvSelect(null);
            cvClearSelHighlight();
            return;
        }
        CV.panning = true;
        stage.classList.add('panning');
        CV.lastX = e.clientX; CV.lastY = e.clientY;
        cvSelect(null);
        cvClearSelHighlight();
    });

    window.removeEventListener('mousemove', cvOnMove);
    window.removeEventListener('mouseup', cvOnUp);
    window.addEventListener('mousemove', cvOnMove);
    window.addEventListener('mouseup', cvOnUp);

    window.removeEventListener('keydown', cvToolKeyDown);
    window.removeEventListener('keyup', cvToolKeyUp);
    window.addEventListener('keydown', cvToolKeyDown);
    window.addEventListener('keyup', cvToolKeyUp);

    cvApplyTool();   // 应用初始工具（cursor + 按钮高亮）
}

// 切换画布工具：hand=抓手平移 / pointer=箭头选择编辑
function cvSetTool(tool) {
    CV.tool = (tool === 'pointer') ? 'pointer' : 'hand';
    try { localStorage.setItem('hotai_cv_tool', CV.tool); } catch (e) {}
    cvApplyTool();
}

function cvApplyTool() {
    const stage = document.getElementById('cv-stage');
    if (stage) stage.classList.toggle('tool-pointer', CV.tool === 'pointer');
    const bh = document.getElementById('cv-tool-hand');
    const bp = document.getElementById('cv-tool-pointer');
    if (bh) bh.classList.toggle('active', CV.tool === 'hand');
    if (bp) bp.classList.toggle('active', CV.tool === 'pointer');
}

// 键盘：H=抓手 V=箭头；按住空格临时平移
function cvToolKeyDown(e) {
    if (!document.getElementById('cv-stage')) return;                  // 不在画布页不处理
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return; // 输入框内不拦截
    if (e.code === 'Space') {
        if (!CV._spacePan) { CV._spacePan = true; document.getElementById('cv-stage')?.classList.add('panning'); }
        e.preventDefault();
    } else if (e.key === 'h' || e.key === 'H') {
        cvSetTool('hand');
    } else if (e.key === 'v' || e.key === 'V') {
        cvSetTool('pointer');
    }
}

function cvToolKeyUp(e) {
    if (e.code === 'Space') {
        CV._spacePan = false;
        if (!CV.panning) document.getElementById('cv-stage')?.classList.remove('panning');
    }
}

function cvOnMove(e) {
    if (CV._marquee) {
        const stage = document.getElementById('cv-stage');
        if (!stage) { CV._marquee = null; return; }
        const rect = stage.getBoundingClientRect();
        CV._marquee.x1 = (e.clientX - rect.left - CV.tx) / CV.scale;
        CV._marquee.y1 = (e.clientY - rect.top - CV.ty) / CV.scale;
        cvRenderMarquee();
        return;
    }
    if (CV._groupResize) {
        // 整组缩放：以组左上为锚点，等比缩放组内所有节点的相对位置与尺寸
        const g = CV._groupResize.g;
        const b = CV._groupResize.box;
        let factor = 1 + (e.clientX - CV.lastX) / CV.scale / Math.max(120, b.w);
        factor = Math.max(0.2, factor);
        CV._groupResize.snapshot.forEach(s => {
            const n = CV.nodes.find(x => x.id === s.id);
            if (!n) return;
            n.x = b.x + (s.x - b.x) * factor;
            n.y = b.y + (s.y - b.y) * factor;
            n.w = Math.max(60, s.w * factor);
            n.h = Math.max(60, s.h * factor);
            const dom = document.getElementById('cvn-' + n.id);
            if (dom) { dom.style.left = n.x + 'px'; dom.style.top = n.y + 'px'; dom.style.width = n.w + 'px'; dom.style.height = n.h + 'px'; }
        });
        cvRenderGroups();
        return;
    }
    if (CV._groupDrag) {
        const dx = (e.clientX - CV.lastX) / CV.scale;
        const dy = (e.clientY - CV.lastY) / CV.scale;
        CV.lastX = e.clientX; CV.lastY = e.clientY;
        CV._groupDrag.ids.forEach(id => {
            const n = CV.nodes.find(x => x.id === id);
            if (!n) return;
            n.x += dx; n.y += dy;
            const dom = document.getElementById('cvn-' + n.id);
            if (dom) { dom.style.left = n.x + 'px'; dom.style.top = n.y + 'px'; }
        });
        cvRenderGroups();
        return;
    }
    if (CV.panning) {
        CV.tx += e.clientX - CV.lastX;
        CV.ty += e.clientY - CV.lastY;
        CV.lastX = e.clientX; CV.lastY = e.clientY;
        cvApplyTransform();
    } else if (CV.resizingNode) {
        const n = CV.resizingNode;
        let nw = CV._rw + (e.clientX - CV.lastX) / CV.scale;
        let nh = CV._rh + (e.clientY - CV.lastY) / CV.scale;
        nw = Math.max(80, nw);
        nh = Math.max(80, nh);
        if (CV._rAspect) {   // 锁定比例
            nh = nw / CV._rAspect;
            if (nh < 80) { nh = 80; nw = nh * CV._rAspect; }
        }
        n.w = nw; n.h = nh;
        const dom = document.getElementById('cvn-' + n.id);
        if (dom) { dom.style.width = nw + 'px'; dom.style.height = nh + 'px'; }
        const sz = document.getElementById('cvsz-' + n.id);
        if (sz) sz.textContent = Math.round(nw) + '×' + Math.round(nh);
        cvRenderGroups();
    } else if (CV.draggingNode) {
        const n = CV.draggingNode;
        n.x += (e.clientX - CV.lastX) / CV.scale;
        n.y += (e.clientY - CV.lastY) / CV.scale;
        CV.lastX = e.clientX; CV.lastY = e.clientY;
        const dom = document.getElementById('cvn-' + n.id);
        if (dom) { dom.style.left = n.x + 'px'; dom.style.top = n.y + 'px'; }
        cvRenderGroups();
    }
}

function cvOnUp() {
    if (CV._marquee) {
        cvFinishMarquee();
        CV._marquee = null;
        document.getElementById('cv-marquee')?.remove();
        return;
    }
    const changed = CV.panning || CV.draggingNode || CV.resizingNode || CV._groupDrag || CV._groupResize;
    if (CV.panning) { CV.panning = false; document.getElementById('cv-stage')?.classList.remove('panning'); }
    CV.draggingNode = null;
    CV.resizingNode = null;
    CV._groupDrag = null;
    CV._groupResize = null;
    if (changed) cvPersist();
}

// ---------- 框选成组 ----------
function cvRenderMarquee() {
    const world = document.getElementById('cv-world');
    if (!world || !CV._marquee) return;
    let box = document.getElementById('cv-marquee');
    if (!box) { box = document.createElement('div'); box.className = 'cv-marquee'; box.id = 'cv-marquee'; world.appendChild(box); }
    const m = CV._marquee;
    const x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1);
    const w = Math.abs(m.x1 - m.x0), h = Math.abs(m.y1 - m.y0);
    box.style.left = x + 'px'; box.style.top = y + 'px'; box.style.width = w + 'px'; box.style.height = h + 'px';
}

function cvFinishMarquee() {
    const m = CV._marquee;
    const x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1);
    const w = Math.abs(m.x1 - m.x0), h = Math.abs(m.y1 - m.y0);
    if (w < 10 && h < 10) { cvClearSelHighlight(); return; }  // 视为点击
    CV._sel = new Set();
    CV.nodes.forEach(n => {
        // 节点中心落在框内即选中
        const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
        if (cx >= x && cx <= x + w && cy >= y && cy <= y + h) CV._sel.add(n.id);
    });
    cvRefreshSelHighlight();
    if (CV._sel.size >= 1) cvShowGroupBar();
}

function cvClearSelHighlight() {
    CV._sel = new Set();
    document.querySelectorAll('.cv-node.group-sel').forEach(d => d.classList.remove('group-sel'));
    document.getElementById('cv-group-bar')?.remove();
}

function cvRefreshSelHighlight() {
    document.querySelectorAll('.cv-node.group-sel').forEach(d => d.classList.remove('group-sel'));
    CV._sel.forEach(id => document.getElementById('cvn-' + id)?.classList.add('group-sel'));
}

// 选中后浮出「成组」操作条
function cvShowGroupBar() {
    document.getElementById('cv-group-bar')?.remove();
    const ids = [...CV._sel];
    if (!ids.length) return;
    const b = cvBBox(ids);
    if (!b) return;
    const world = document.getElementById('cv-world');
    const bar = document.createElement('div');
    bar.className = 'cv-group-bar'; bar.id = 'cv-group-bar';
    bar.style.left = b.x + 'px'; bar.style.top = (b.y - 4) + 'px';
    bar.style.transform = 'translateY(-100%)';
    const selImgs = ids.filter(id => { const n = CV.nodes.find(x => x.id === id); return n && n.type === 'image' && n.url; });
    const selMedia = ids.filter(id => { const n = CV.nodes.find(x => x.id === id); return n && (n.type === 'image' || n.type === 'video') && n.url; });
    bar.innerHTML = `<button onclick="cvMakeGroup()">🔗 成组 (${ids.length})</button>`
        + (selMedia.length ? `<button onclick="cvTrayAddMany([${selMedia.map(i => i).join(',')}])" title="把选中的素材加入剪辑篮统一剪辑">➕ 剪辑篮 (${selMedia.length})</button>` : '')
        + (selImgs.length ? `<button onclick="cvBatchImageToVideo([${selImgs.map(i => "'" + i + "'").join(',')}])" title="把选中的分镜图批量生成视频">🎬 生成分镜视频 (${selImgs.length})</button>` : '')
        + `<button onclick="cvClearSelHighlight()">✕ 取消</button>`;
    world.appendChild(bar);
}

// 计算若干节点的世界坐标包围盒
function cvBBox(ids) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    ids.forEach(id => {
        const n = CV.nodes.find(x => x.id === id);
        if (!n) return;
        minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.w); maxY = Math.max(maxY, n.y + n.h);
    });
    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

// 把当前选中节点组成一个组
function cvMakeGroup() {
    const ids = [...CV._sel].filter(id => CV.nodes.some(n => n.id === id));
    if (ids.length < 1) return;
    const gid = 'g_' + Date.now().toString(36);
    // 从旧组移除这些节点
    CV.groups.forEach(g => { g.nodeIds = g.nodeIds.filter(id => !ids.includes(id)); });
    CV.groups = CV.groups.filter(g => g.nodeIds.length);
    CV.groups.push({ id: gid, nodeIds: ids, name: '组 ' + (CV.groups.length + 1) });
    ids.forEach(id => { const n = CV.nodes.find(x => x.id === id); if (n) n.gid = gid; });
    cvClearSelHighlight();
    cvRenderGroups();
    cvPersist(true);
    toast(`已成组：${ids.length} 个画面可整体拖动/缩放`, 'ok');
}

// 渲染所有分组外框
function cvRenderGroups() {
    const world = document.getElementById('cv-world');
    if (!world) return;
    // 清掉旧的
    world.querySelectorAll('.cv-group').forEach(el => el.remove());
    CV.groups.forEach(g => {
        const b = cvBBox(g.nodeIds);
        if (!b) return;
        const pad = 14;
        const box = document.createElement('div');
        box.className = 'cv-group';
        box.id = 'cvg-' + g.id;
        box.style.left = (b.x - pad) + 'px';
        box.style.top = (b.y - pad) + 'px';
        box.style.width = (b.w + pad * 2) + 'px';
        box.style.height = (b.h + pad * 2) + 'px';
        // 组内有图片节点 → 提供「批量转视频」入口
        const hasImg = g.nodeIds.some(id => { const n = CV.nodes.find(x => x.id === id); return n && n.type === 'image' && n.url; });
        box.innerHTML = `
            <div class="cv-group-label" onmousedown="cvStartGroupDrag(event,'${g.id}')" title="拖动整组">
                🔗 ${escapeHtml(g.name || '组')}
                ${hasImg ? `<span class="cv-gl-vid" onmousedown="event.stopPropagation()" onclick="event.stopPropagation();cvGroupToVideos('${g.id}')" title="把组内分镜图批量生成视频">🎬 生成分镜视频</span>` : ''}
                <span class="cv-gl-del" onclick="event.stopPropagation();cvUngroup('${g.id}')" title="解散组">✕</span>
            </div>
            <div class="cv-group-handle" onmousedown="cvStartGroupResize(event,'${g.id}')" title="整组缩放"></div>`;
        world.appendChild(box);
    });
}

function cvStartGroupDrag(e, gid) {
    e.stopPropagation(); e.preventDefault();
    const g = CV.groups.find(x => x.id === gid);
    if (!g) return;
    CV._groupDrag = { gid, ids: g.nodeIds.slice() };
    CV.lastX = e.clientX; CV.lastY = e.clientY;
}

function cvStartGroupResize(e, gid) {
    e.stopPropagation(); e.preventDefault();
    const g = CV.groups.find(x => x.id === gid);
    if (!g) return;
    const box = cvBBox(g.nodeIds);
    if (!box) return;
    CV._groupResize = {
        g, box,
        snapshot: g.nodeIds.map(id => { const n = CV.nodes.find(x => x.id === id); return { id, x: n.x, y: n.y, w: n.w, h: n.h }; })
    };
    CV.lastX = e.clientX; CV.lastY = e.clientY;
}

function cvUngroup(gid) {
    const g = CV.groups.find(x => x.id === gid);
    if (g) g.nodeIds.forEach(id => { const n = CV.nodes.find(x => x.id === id); if (n) delete n.gid; });
    CV.groups = CV.groups.filter(x => x.id !== gid);
    cvRenderGroups();
    cvPersist(true);
}

// 把本轮生成的分镜图一键成组
function cvGroupAllPanels() {
    const ids = CV.nodes.filter(n => n.type === 'image' && (n.badge === '漫剧' || n._flowName === '漫剧' || n.badge === CV_FLOWS[CV.flow]?.badge)).map(n => n.id);
    if (ids.length < 2) { toast('没有可成组的画面', 'err'); return; }
    CV._sel = new Set(ids);
    cvMakeGroup();
}

function cvApplyTransform() {
    const world = document.getElementById('cv-world');
    if (world) world.style.transform = `translate(${CV.tx}px,${CV.ty}px) scale(${CV.scale})`;
    const zv = document.getElementById('cv-zoom-val');
    if (zv) zv.textContent = Math.round(CV.scale * 100) + '%';
    cvPersist();
}

function cvZoom(delta) {
    const stage = document.getElementById('cv-stage');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    cvZoomAt(rect.width / 2, rect.height / 2, delta);
}

function cvZoomAt(sx, sy, delta) {
    const old = CV.scale;
    let next = Math.min(3, Math.max(0.2, old * (1 + delta)));
    if (next === old) return;
    // 保持鼠标点在缩放前后指向同一 world 坐标
    const wx = (sx - CV.tx) / old, wy = (sy - CV.ty) / old;
    CV.scale = next;
    CV.tx = sx - wx * next;
    CV.ty = sy - wy * next;
    cvApplyTransform();
}

function cvReset() { CV.scale = 1; CV.tx = 0; CV.ty = 0; cvApplyTransform(); }

function cvFit() {
    if (!CV.nodes.length) { cvReset(); return; }
    const stage = document.getElementById('cv-stage');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    CV.nodes.forEach(n => {
        minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.w); maxY = Math.max(maxY, n.y + n.h);
    });
    const pad = 60;
    const cw = maxX - minX + pad * 2, ch = maxY - minY + pad * 2;
    const scale = Math.min(rect.width / cw, rect.height / ch, 1.5);
    CV.scale = scale;
    CV.tx = (rect.width - cw * scale) / 2 - (minX - pad) * scale;
    CV.ty = (rect.height - ch * scale) / 2 - (minY - pad) * scale;
    cvApplyTransform();
}

function cvClear() {
    if (CV.nodes.length && !confirm('确定清空画布上的所有内容？')) return;
    CV.nodes = [];
    document.getElementById('cv-world').innerHTML = '';
    document.getElementById('cv-empty').style.display = '';
    cvReset();
    cvPersist(true);
}

// ---------- 节点管理 ----------
function cvAddNode(opts) {
    const id = ++CV.seq;
    const node = Object.assign({
        id, type: 'image', x: CV._placeX, y: CV._placeY, w: 300, h: 300,
        title: '节点', badge: '', url: '', text: '', loading: false
    }, opts);
    CV.nodes.push(node);
    // 网格式自动排布，避免重叠
    CV._placeX += (node.w + 28);
    if (CV._placeX > 40 + (node.w + 28) * 3) { CV._placeX = 40; CV._placeY += (node.h + 60); }
    cvRenderNode(node);
    document.getElementById('cv-empty').style.display = 'none';
    return node;
}

function cvRenderNode(n) {
    const world = document.getElementById('cv-world');
    if (!world) return;
    let dom = document.getElementById('cvn-' + n.id);
    if (!dom) {
        dom = document.createElement('div');
        dom.className = 'cv-node';
        dom.id = 'cvn-' + n.id;
        world.appendChild(dom);
    }
    dom.style.left = n.x + 'px'; dom.style.top = n.y + 'px';
    dom.style.width = n.w + 'px'; dom.style.height = n.h + 'px';

    let bodyHtml = '';
    let actionsHtml = '';
    if (n.loading) {
        bodyHtml = `<div class="cv-node-loading"><div class="sp"></div><div>${escapeHtml(n.loadingText || 'AI 生成中…')}</div></div>`;
    } else if (n.type === 'image') {
        bodyHtml = `<img src="${n.url}" alt="${escapeHtml(n.title)}" loading="lazy" onclick="cvPreview('${n.url}')" style="cursor:zoom-in">`;
        if (n.url) actionsHtml = `<div class="cv-node-actions"><button onclick="event.stopPropagation();cvTrayAdd(${n.id})" title="加入剪辑篮，与其他素材统一剪辑">➕ 剪辑篮</button><button onclick="event.stopPropagation();cvAiEditImage(${n.id})" title="以这张图为参考，输入指令做AI编辑/图生图">🎨 AI编辑</button><button onclick="event.stopPropagation();cvImageToVideo(${n.id})" title="用这张图生成视频">▶ 生成视频</button>${n._prompt ? `<button onclick="event.stopPropagation();cvRegenImage(${n.id})" title="用相同提示词再生成一张，可在多个版本间挑选">🔄 重生成</button>` : ''}</div>`;
    } else if (n.type === 'video') {
        bodyHtml = `<video src="${n.url}" controls preload="metadata"></video>`;
        if (n.url) actionsHtml = `<div class="cv-node-actions"><button onclick="event.stopPropagation();cvTrayAdd(${n.id})" title="加入剪辑篮，与其他素材统一剪辑">➕ 剪辑篮</button><button onclick="event.stopPropagation();cvEditVideo(${n.id})" title="裁剪/变速/静音">✂️ 编辑</button><button onclick="event.stopPropagation();cvOpenFilm(${n.id})" title="自动配音+字幕+平滑过渡，剪成完整成片">🎬 一键成片</button><button onclick="event.stopPropagation();cvOpenConcat(${n.id})" title="纯拼接成完整短片">🔗 拼接</button>${n._srcUrl ? `<button onclick="event.stopPropagation();cvRegenVideo(${n.id})" title="用同一张图再生成一段视频，可在多个版本间挑选">🔄 重生成</button>` : ''}</div>`;
    } else if (n.type === 'text') {
        bodyHtml = `<div class="cv-node-body text">${escapeHtml(n.text)}</div>`;
    } else if (n.type === 'error') {
        bodyHtml = `<div class="cv-node-loading" style="color:var(--danger)">⚠️<div>${escapeHtml(n.text || '生成失败')}</div>${n._prompt || n._srcUrl ? `<button class="cv-retry-btn" onclick="cvRetryNode(${n.id})">🔄 重试</button>` : ''}</div>`;
    }

    // 多候选切换条：当节点有 2+ 个已生成版本时显示 ◀ x/y ▶
    let variantHtml = '';
    if (!n.loading && (n.type === 'image' || n.type === 'video') && Array.isArray(n._variants) && n._variants.length > 1) {
        const cur = (n._variantIdx || 0) + 1, tot = n._variants.length;
        variantHtml = `<div class="cv-variant-bar" onmousedown="event.stopPropagation()">
            <button onclick="event.stopPropagation();cvPickVariant(${n.id},-1)" ${cur <= 1 ? 'disabled' : ''} title="上一个版本">‹</button>
            <span class="vb-idx">${cur}/${tot}</span>
            <button onclick="event.stopPropagation();cvPickVariant(${n.id},1)" ${cur >= tot ? 'disabled' : ''} title="下一个版本">›</button>
        </div>`;
    }
    // 重生成进行中的浮层（不销毁已有内容，避免闪烁）
    const regenHtml = n._regen ? `<div class="cv-node-regen-spin"><div class="sp"></div><div>${escapeHtml(n._regenText || '重新生成中…')}</div></div>` : '';

    dom.innerHTML = `
        <div class="cv-node-head" onmousedown="cvStartDragNode(event, ${n.id})">
            <span class="cv-node-title">${escapeHtml(n.title)}</span>
            ${n.badge ? `<span class="cv-node-badge">${escapeHtml(n.badge)}</span>` : ''}
            <span class="cv-node-size" id="cvsz-${n.id}">${Math.round(n.w)}×${Math.round(n.h)}</span>
            <button class="cv-node-del" onclick="cvDelNode(${n.id})" title="删除">×</button>
        </div>
        ${n.type === 'text' ? bodyHtml : `<div class="cv-node-body">${bodyHtml}</div>`}
        ${variantHtml}
        ${actionsHtml}
        ${regenHtml}
        <div class="cv-node-resize" onmousedown="cvStartResize(event, ${n.id})" title="拖拽调整大小"></div>
    `;
    dom.onmousedown = (e) => { if (!e.target.closest('.cv-node-head') && !e.target.closest('.cv-node-resize') && !e.target.closest('.cv-node-actions')) cvSelect(n.id); };
}

// 开始拖拽缩放节点（右下角手柄）
function cvStartResize(e, id) {
    e.stopPropagation(); e.preventDefault();
    const n = CV.nodes.find(x => x.id === id);
    if (!n) return;
    CV.resizingNode = n;
    CV.lastX = e.clientX; CV.lastY = e.clientY;
    CV._rw = n.w; CV._rh = n.h;
    CV._rAspect = e.shiftKey ? (n.w / n.h) : 0;  // 按住 Shift 锁定比例
    cvSelect(id);
}

function cvStartDragNode(e, id) {
    if (e.target.closest('.cv-node-del')) return;
    e.stopPropagation();
    const node = CV.nodes.find(n => n.id === id);
    // 若节点属于某个组 → 拖动整组
    const g = node && node.gid ? CV.groups.find(x => x.id === node.gid) : null;
    if (g) {
        CV._groupDrag = { gid: g.id, ids: g.nodeIds.slice() };
        CV.lastX = e.clientX; CV.lastY = e.clientY;
        cvSelect(id);
        return;
    }
    CV.draggingNode = node;
    CV.lastX = e.clientX; CV.lastY = e.clientY;
    cvSelect(id);
}

function cvSelect(id) {
    CV.selected = id;
    document.querySelectorAll('.cv-node').forEach(d => d.classList.toggle('selected', d.id === 'cvn-' + id));
}

function cvDelNode(id) {
    CV.nodes = CV.nodes.filter(n => n.id !== id);
    document.getElementById('cvn-' + id)?.remove();
    // 从分组移除
    CV.groups.forEach(g => { g.nodeIds = g.nodeIds.filter(x => x !== id); });
    CV.groups = CV.groups.filter(g => g.nodeIds.length);
    // 从剪辑篮移除
    if (Array.isArray(CV.tray) && CV.tray.some(t => String(t.nid) === String(id))) {
        CV.tray = CV.tray.filter(t => String(t.nid) !== String(id));
        cvRenderTray();
    }
    cvRenderGroups();
    if (!CV.nodes.length) document.getElementById('cv-empty').style.display = '';
    cvPersist(true);
}

function cvUpdateNode(n, patch) {
    Object.assign(n, patch);
    cvRenderNode(n);
}

function cvPreview(url) {
    const m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:99999;display:flex;align-items:center;justify-content:center;cursor:zoom-out;padding:40px';
    m.onclick = () => m.remove();
    const isVideo = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
    m.innerHTML = isVideo
        ? `<video src="${url}" controls autoplay style="max-width:92%;max-height:92%;border-radius:8px;box-shadow:0 10px 40px rgba(0,0,0,0.6)" onclick="event.stopPropagation()">`
        : `<img src="${url}" style="max-width:92%;max-height:92%;border-radius:8px;box-shadow:0 10px 40px rgba(0,0,0,0.6)">`;
    document.body.appendChild(m);
}

// ---------- AI 对话式创作向导（接后台 VOD 默认生文模型） ----------
function cvRestart(autoFlow) {
    CV.flow = null; CV.step = 0; CV.answers = {}; CV.busy = false;
    CV.chat = [];   // 清空会话历史（重新开始）
    document.getElementById('cv-steps').style.display = 'none';
    const inputWrap = document.getElementById('cv-guide-input');
    if (inputWrap) inputWrap.style.display = 'flex';   // 对话模式：输入框常驻
    document.getElementById('cv-guide-sub').textContent = '💬 对话式创作';
    const body = document.getElementById('cv-guide-body');
    body.innerHTML = '';
    const inp = document.getElementById('cv-input');
    if (inp) inp.placeholder = '描述你想创作的内容，或直接提问…';
    // 项目类型直连脚本化流程（老的一步步引导，作为“快捷模式”保留）
    if (autoFlow && CV_FLOWS[autoFlow]) {
        cvBotMsg('你好，我是创作向导 🔥', false);
        cvPickFlow(autoFlow);
        return;
    }
    cvBotMsg('你好，我是你的 AI 创作向导 🔥\n直接告诉我你的创作想法，我可以帮你**构思剧本、设计分镜、生成画面**。也可以基于这个项目里已有的素材继续创作。\n\n试试直接说：「根据已有素材生成分镜15秒视频」，或点下面的快捷流程 👇', false);
    const grid = document.createElement('div');
    grid.className = 'cv-flow-grid';
    grid.innerHTML = Object.entries(CV_FLOWS).map(([k, f]) => `
        <div class="cv-flow-card" onclick="cvPickFlow('${k}')">
            <div class="ic">${f.icon}</div>
            <div class="nm">${f.name}</div>
            <div class="ds">${f.desc}</div>
        </div>`).join('');
    body.appendChild(grid);
    cvScrollGuide();
    setTimeout(() => document.getElementById('cv-input')?.focus(), 120);
}

function cvPickFlow(key) {
    CV.flow = key; CV.step = 0; CV.answers = {};
    const f = CV_FLOWS[key];
    document.getElementById('cv-guide-sub').textContent = `${f.icon} ${f.name}制作中`;
    document.getElementById('cv-guide-input').style.display = 'flex';
    // 移除流程选择卡片
    document.querySelector('.cv-flow-grid')?.remove();
    cvMeMsg(`我要做${f.name}`);
    cvRenderSteps();
    cvAskStep();
}

function cvRenderSteps() {
    const f = CV_FLOWS[CV.flow];
    const wrap = document.getElementById('cv-steps');
    wrap.style.display = 'flex';
    wrap.innerHTML = f.steps.map((s, i) =>
        `<div class="st ${i < CV.step ? 'done' : i === CV.step ? 'cur' : ''}"></div>`).join('');
}

function cvAskStep() {
    const f = CV_FLOWS[CV.flow];
    if (CV.step >= f.steps.length) { cvFinishFlow(); return; }
    const s = f.steps[CV.step];
    cvBotMsg(s.q);
    const inp = document.getElementById('cv-input');
    inp.placeholder = s.ph || '输入你的回答…';
    // 若该步骤有快捷选项，渲染选项按钮
    if (s.opts) {
        const body = document.getElementById('cv-guide-body');
        const wrap = document.createElement('div');
        wrap.className = 'cv-opts';
        wrap.id = 'cv-cur-opts';
        wrap.innerHTML = s.opts.map(o => `<button class="cv-opt" onclick="cvPickOpt(this,'${o.replace(/'/g,"\\'")}')">${o}</button>`).join('');
        body.appendChild(wrap);
    }
    cvScrollGuide();
    setTimeout(() => document.getElementById('cv-input')?.focus(), 100);
}

function cvPickOpt(btn, val) {
    // 直接把选项作为答案提交
    const inp = document.getElementById('cv-input');
    inp.value = val;
    cvSubmitInput();
}

function cvSubmitInput() {
    if (CV.busy) return;
    if (!requireLogin('AI 创作')) return;
    const inp = document.getElementById('cv-input');
    const val = inp.value.trim();
    if (!val) return;
    // 脚本化流程进行中：沿用逐步问答
    if (CV.flow && CV_FLOWS[CV.flow]) {
        const f = CV_FLOWS[CV.flow];
        const s = f.steps[CV.step];
        CV.answers[s.key] = val;
        cvMeMsg(val);
        inp.value = ''; cvAutoGrow(inp);
        document.getElementById('cv-cur-opts')?.remove();
        CV.step++;
        cvRenderSteps();
        cvAskStep();
        return;
    }
    // 自由对话创作模式 → 走后台 VOD 生文模型
    inp.value = ''; cvAutoGrow(inp);
    cvChatSend(val);
}

function cvInputKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); cvSubmitInput(); }
}

function cvAutoGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 100) + 'px'; }

async function cvFinishFlow() {
    if (!requireLogin('AI 生成')) return;
    const f = CV_FLOWS[CV.flow];
    // 漫剧走分阶段：先剧本 + 主角图，再分镜
    if (f.staged) { return cvComicStage1(); }
    const prompts = f.buildPrompts(CV.answers);
    cvBotMsg(`太好了，信息齐全 ✅\n我将为你生成 ${prompts.length} 张「${f.name}」画面，正在落到左侧画布上，请稍候…`);
    document.getElementById('cv-guide-input').style.display = 'none';
    document.getElementById('cv-steps').innerHTML = document.getElementById('cv-steps').innerHTML.replace(/cur/g, 'done');
    CV.busy = true;

    const ok = await cvBatchGenerate(prompts, f.badge, f.name);

    CV.busy = false;
    const failed = prompts.length - ok;
    cvBotMsg(`完成啦 🎉 成功生成 ${ok}/${prompts.length} 张画面。${failed ? `\n有 ${failed} 张生成失败，点画面上的「🔄 重试」可单独重生成。` : ''}\n\n你可以：\n· 在画布上拖动、缩放查看\n· 点图片放大预览\n· 继续做下一个 👇`);
    cvFinishOps();
}

// 批量并发生成（限并发3），实时落画布带进度。返回成功数。
// refUrls：可选参考图（角色一致性）；resolution：可选分辨率
async function cvBatchGenerate(prompts, badge, flowName, opts) {
    opts = opts || {};
    const CONCURRENCY = 3;
    const startCount = CV.nodes.length;
    // 先把所有 loading 占位节点铺到画布，用户立刻看到布局
    const nodes = prompts.map(p => cvAddNode({
        type: 'image', title: p.label, badge: badge || '',
        w: p.w || 320, h: p.h || 320, loading: true,
        loadingText: `排队中…`,
        _prompt: p.prompt, _flowName: flowName || CV.flow || '',
        _refUrls: opts.refUrls || null,
        _resolution: opts.resolution || null
    }));
    setTimeout(cvFit, 200);
    let ok = 0, done = 0;
    let idx = 0;
    const total = nodes.length;
    async function worker() {
        while (idx < nodes.length) {
            const my = idx++;
            const node = nodes[my];
            const success = await cvGenNode(node);
            if (success) ok++;
            done++;
            const sub = document.getElementById('cv-guide-sub');
            if (sub) sub.textContent = `生成中… ${done}/${total}`;
        }
    }
    const workers = [];
    for (let i = 0; i < Math.min(CONCURRENCY, nodes.length); i++) workers.push(worker());
    await Promise.all(workers);
    cvFit();
    return ok;
}

function cvFinishOps() {
    const body = document.getElementById('cv-guide-body');
    const ops = document.createElement('div');
    ops.className = 'cv-opts';
    ops.innerHTML = `
        <button class="cv-opt" onclick="cvContinueSame()">🔁 再生成一组</button>
        <button class="cv-opt" onclick="cvGroupAllPanels()">🎞️ 全部成组</button>
        <button class="cv-opt" onclick="cvRestart()">🆕 换个流程</button>`;
    body.appendChild(ops);
    cvScrollGuide();
}

// ===== 漫剧分阶段流程 =====
// 阶段1：生成剧本文本 + 主角定妆图
async function cvComicStage1() {
    const f = CV_FLOWS.comic;
    const a = CV.answers;
    document.getElementById('cv-guide-input').style.display = 'none';
    document.getElementById('cv-steps').innerHTML = document.getElementById('cv-steps').innerHTML.replace(/cur/g, 'done');
    CV.busy = true;
    const n = parseInt(a.panels) || 4;

    cvBotMsg(`信息齐全 ✅ 漫剧分两步来：\n① 先写剧本 + 生成主角定妆图\n② 用主角形象批量生成 ${n} 个分镜\n\n正在创作剧本…📝`);

    // 1) 生成剧本文本节点
    const scriptNode = cvAddNode({
        type: 'text', title: '📜 剧本', badge: '漫剧',
        w: 340, h: 300, loading: true, loadingText: 'AI 编写剧本中…'
    });
    setTimeout(cvFit, 150);
    let shots = [];
    try {
        const sys = '你是资深漫剧编剧。根据主题创作一部适合分镜表现的短篇漫剧剧本，语言精炼、画面感强。';
        const prompt = `主题：${a.theme}\n画风：${a.style}\n主角：${a.role}\n分镜数：${n}\n\n请输出：\n1）一句话故事简介\n2）${n}个分镜的画面描述（每个分镜1行，格式「分镜X：画面内容」，聚焦人物动作/场景/情绪，便于生图）。\n直接输出，不要额外说明。`;
        const r = await $post('/aigc/text', { prompt, system: sys, max_tokens: 1200, temperature: 0.85 }, { timeout: 90000 });
        if (r.status === 'success' && r.text) {
            cvUpdateNode(scriptNode, { loading: false, type: 'text', text: r.text });
            // 解析「分镜X：xxx」
            shots = (r.text.match(/分镜\s*\d+\s*[：:]\s*(.+)/g) || []).map(l => l.replace(/分镜\s*\d+\s*[：:]\s*/, '').trim());
            CVP.update(CV.pid, { script: r.text });
        } else { throw new Error(r.message || '剧本生成失败'); }
    } catch (e) {
        cvUpdateNode(scriptNode, { loading: false, type: 'text', text: `（剧本生成失败，将直接用主题生成分镜）\n${a.theme}` });
    }
    CV._comicShots = shots;

    // 2) 生成主角定妆图
    cvBotMsg('剧本好了 ✅ 正在生成主角定妆图（角色一致性锚点）…🎨');
    const heroNode = cvAddNode({
        type: 'image', title: '🧍 主角定妆图', badge: '主角',
        w: 300, h: 380, loading: true, loadingText: '生成主角形象…',
        _prompt: f.heroPrompt(a), _flowName: '漫剧'
    });
    cvFit();
    const heroOk = await cvGenNode(heroNode);
    CV.busy = false;

    if (heroOk && heroNode.url) {
        CV.answers._heroUrl = heroNode.url;
        try { CVP.update(CV.pid, { heroUrl: heroNode.url }); } catch(e){}
        cvBotMsg(`主角定妆图完成 🎉\n确认这个形象后，我会用它作为参考批量生成 ${n} 个分镜，保持角色一致。`);
    } else {
        cvBotMsg(`主角图生成失败了，可以点图上「🔄 重试」重生成，或直接继续（分镜将仅按文字描述保持一致）。`);
    }
    // 确认按钮 → 进入阶段2
    const body = document.getElementById('cv-guide-body');
    const ops = document.createElement('div');
    ops.className = 'cv-opts';
    ops.innerHTML = `
        <button class="cv-opt" onclick="cvComicStage2()">✅ 用这个主角，生成分镜</button>
        <button class="cv-opt" onclick="cvRestart('comic')">↩️ 重来</button>`;
    body.appendChild(ops);
    cvScrollGuide();
}

// 阶段2：用主角图批量生成分镜
async function cvComicStage2() {
    if (CV.busy) return;
    document.querySelector('.cv-guide-body .cv-opts:last-child')?.remove();
    const f = CV_FLOWS.comic;
    const a = CV.answers;
    const n = parseInt(a.panels) || 4;
    const prompts = f.buildPanels(a, CV._comicShots || []);
    const heroUrl = a._heroUrl || (CVP.get(CV.pid) || {}).heroUrl || '';
    cvBotMsg(`开始批量生成 ${n} 个分镜${heroUrl ? '（以主角图为参考，保持形象一致）' : ''}，并发生成中…⚡`);
    CV.busy = true;
    const ok = await cvBatchGenerate(prompts, f.badge, '漫剧', {
        refUrls: heroUrl ? [heroUrl] : null
    });
    CV.busy = false;
    const failed = prompts.length - ok;
    document.getElementById('cv-guide-sub').textContent = '🎬 漫剧制作中';
    cvBotMsg(`分镜完成 🎉 成功 ${ok}/${prompts.length} 格。${failed ? `\n${failed} 格失败，可点「🔄 重试」。` : ''}\n\n接下来可以：\n· 把图片「▶ 生成视频」\n· 多个视频「🎬 剪成短片」\n· 框选画面「成组」统一管理`);
    cvFinishOps();
}

function cvContinueSame() {
    // 保留答案，重新生成一组（可微调）
    document.querySelector('.cv-guide-body .cv-opts:last-child')?.remove();
    CV.busy = false;
    const f = CV_FLOWS[CV.flow];
    if (f && f.staged) { cvComicStage2(); return; }
    cvFinishFlow();
}

// 设置生成模型（图片/视频），持久化随项目
function cvSetModel(kind, val) {
    if (!val) return;
    CV.models[kind] = val;
    cvPersist();
}

// 解析 "ModelName|version" → {name, version}
function cvParseModel(v) {
    const [name, version] = String(v || '').split('|');
    return { name: name || 'OG', version: version || '' };
}

// 单格生成（含自动重试一次）。成功返回 true，失败返回 false 并把节点标记为可重试的 error
async function cvGenNode(node, isManual) {
    const prompt = node._prompt;
    if (!prompt) { cvUpdateNode(node, { loading: false, type: 'error', text: '缺少生成信息' }); return false; }
    const flowName = node._flowName || CV.flow || '';
    const maxAttempt = 2;  // 首次 + 自动重试 1 次
    for (let attempt = 1; attempt <= maxAttempt; attempt++) {
        cvUpdateNode(node, {
            loading: true, type: 'image', url: '', text: '',
            loadingText: attempt > 1 ? `重试生成「${node.title}」…` : `生成「${node.title}」…`
        });
        try {
            const mdl = cvParseModel(CV.models.image);
            const body = {
                prompt: prompt,
                model_name: mdl.name, model_version: mdl.version,
                resolution: node._resolution || '1024x1024',
                enhance_prompt: 'true'
            };
            // 角色一致性：若有主角图，作为参考图透传（OG 不支持图生图会自动忽略，其他模型生效）
            if (node._refUrls && node._refUrls.length) body.image_urls = node._refUrls;
            const r = await $post('/aigc/image', body, { timeout: 360000 });  // 6 分钟，覆盖轮询上限
            let url = null;
            if (r.status === 'success' && r.url) url = r.url;
            else if (r.status === 'submitted' && r.task_id) url = await pollStudioImage(r.task_id);
            if (url) {
                cvUpdateNode(node, { loading: false, type: 'image', url, _variants: [url], _variantIdx: 0 });
                if (typeof studioAutoSave === 'function') { try { studioAutoSave(url, { type: 'image', model: 'canvas-' + flowName }); } catch(e){} }
                cvAddAsset({ type: 'image', url, title: node.title });  // 入项目素材库
                cvPersist(true);
                return true;
            }
            throw new Error(r.message || '生成失败');
        } catch (e) {
            const isLast = attempt >= maxAttempt;
            if (isLast) {
                cvUpdateNode(node, { loading: false, type: 'error', text: e.message || '生成失败' });
                return false;
            }
            // 自动重试前稍等，给服务端喘息
            await new Promise(r => setTimeout(r, 1500));
        }
    }
    return false;
}

// 手动重试单个失败节点
async function cvRetryNode(id) {
    if (!requireLogin('重试生成')) return;
    const node = CV.nodes.find(n => n.id === id);
    if (!node) return;
    // 视频失败节点：用保存的图/配置重新生成视频
    if (node._srcUrl && node._vidCfg) { await cvRegenVideoInto(node); return; }
    if (!node._prompt) return;
    await cvGenNode(node, true);
    cvFit();
}

// ========== 重新生成（成功素材再生成，多版本挑选） ==========
// 图片：用相同 prompt 再出一张，追加到候选 _variants
async function cvRegenImage(id) {
    if (!requireLogin('重新生成')) return;
    const node = CV.nodes.find(n => n.id === id);
    if (!node || node._regen || !node._prompt) return;
    node._variants = Array.isArray(node._variants) && node._variants.length ? node._variants : (node.url ? [node.url] : []);
    cvUpdateNode(node, { _regen: true, _regenText: '重新生成中…' });
    try {
        const mdl = cvParseModel(CV.models.image);
        const body = {
            prompt: node._prompt,
            model_name: mdl.name, model_version: mdl.version,
            resolution: node._resolution || '1024x1024',
            enhance_prompt: 'true'
        };
        if (node._refUrls && node._refUrls.length) body.image_urls = node._refUrls;
        const r = await $post('/aigc/image', body, { timeout: 360000 });
        let url = null;
        if (r.status === 'success' && r.url) url = r.url;
        else if (r.status === 'submitted' && r.task_id) url = await pollStudioImage(r.task_id);
        if (!url) throw new Error(r.message || '生成失败');
        node._variants.push(url);
        cvUpdateNode(node, { _regen: false, type: 'image', url, _variantIdx: node._variants.length - 1 });
        cvAddAsset({ type: 'image', url, title: node.title + ' · 版本' + node._variants.length });
        cvPersist(true);
        toast(`✅ 已生成新版本（共 ${node._variants.length} 个），可用 ‹ › 挑选`, 'ok');
    } catch (e) {
        cvUpdateNode(node, { _regen: false });
        toast('重新生成失败：' + (e.message || ''), 'err');
    }
}

// 视频：用同一张源图再生成一段，追加到候选
async function cvRegenVideo(id) {
    const node = CV.nodes.find(n => n.id === id);
    if (!node || node._regen) return;
    await cvRegenVideoInto(node);
}

// 视频重生成核心（供重生成按钮与失败重试共用）
async function cvRegenVideoInto(node) {
    if (!node._srcUrl) { toast('缺少源图，无法重新生成', 'err'); return; }
    // 无保存配置时用当前模型兜底
    let cfg = node._vidCfg;
    if (!cfg) {
        const mdl = cvParseModel(CV.models.video);
        const composite = mdl.name + '|' + mdl.version;
        cfg = { prompt: '让画面自然动起来', modelName: mdl.name, modelVersion: mdl.version, duration: 5, hasAudio: CV_AUDIO_MODELS.has(composite), audio: true };
        node._vidCfg = cfg;
    }
    node._variants = Array.isArray(node._variants) && node._variants.length ? node._variants : (node.url ? [node.url] : []);
    cvUpdateNode(node, { _regen: true, _regenText: '🎬 重新生成视频中…' });
    try {
        const body = {
            image_url: node._srcUrl,
            prompt: cfg.prompt || '让画面自然动起来',
            model: 'tencent_vod_aigc',
            model_name: cfg.modelName, model_version: cfg.modelVersion,
            duration: cfg.duration, resolution: '720p'
        };
        if (cfg.hasAudio) body.audio_generation = cfg.audio ? 'true' : 'false';
        const r = await $post('/aigc/video', body, { timeout: 60000 });
        if (r.status === 'error') throw new Error(r.message || '提交失败');
        const taskId = r.task_id || r.job_id;
        if (!taskId) throw new Error('未拿到任务ID');
        const videoUrl = await cvPollVideo(taskId, r.model);
        if (!videoUrl) throw new Error('生成超时');
        node._variants.push(videoUrl);
        cvUpdateNode(node, { _regen: false, loading: false, type: 'video', url: videoUrl, _variantIdx: node._variants.length - 1 });
        cvAddAsset({ type: 'video', url: videoUrl, title: node.title + ' · 版本' + node._variants.length });
        cvPersist(true);
        toast(`✅ 已生成新版本（共 ${node._variants.length} 个），可用 ‹ › 挑选`, 'ok');
    } catch (e) {
        // 若原本就没有成功过（失败重试场景），标回 error；否则保留旧视频
        if (!node.url) cvUpdateNode(node, { _regen: false, loading: false, type: 'error', text: '视频生成失败：' + (e.message || '') });
        else cvUpdateNode(node, { _regen: false });
        toast('重新生成失败：' + (e.message || ''), 'err');
    }
}

// 在候选版本间切换（dir: -1 上一个 / +1 下一个）
function cvPickVariant(id, dir) {
    const node = CV.nodes.find(n => n.id === id);
    if (!node || !Array.isArray(node._variants) || node._variants.length < 2) return;
    let i = (node._variantIdx || 0) + dir;
    i = Math.max(0, Math.min(node._variants.length - 1, i));
    if (i === node._variantIdx) return;
    node._variantIdx = i;
    cvUpdateNode(node, { url: node._variants[i] });
    cvPersist(true);
}

// ========== AI 编辑 / 图生图（以现有素材为参考图，输入指令生成新图） ==========
// srcUrl 可选：直接传素材 URL（素材库场景）；否则用节点 id
async function cvAiEditImage(id, srcUrl, srcTitle) {
    let node = null, refUrl = srcUrl, title = srcTitle || '素材';
    if (id != null) {
        node = CV.nodes.find(n => n.id === id);
        if (!node || !node.url) return;
        refUrl = node.url; title = node.title || '素材';
    }
    if (!refUrl) { toast('缺少参考图', 'err'); return; }
    const cfg = await cvAiEditDialog(refUrl, id != null);
    if (!cfg) return;
    const mdl = cvParseModel(CV.models.image);
    const doGen = async (targetNode) => {
        const body = {
            prompt: cfg.prompt,
            model_name: mdl.name, model_version: mdl.version,
            resolution: (node && node._resolution) || '1024x1024',
            enhance_prompt: 'true',
            image_urls: [refUrl]
        };
        const r = await $post('/aigc/image', body, { timeout: 360000 });
        let url = null;
        if (r.status === 'success' && r.url) url = r.url;
        else if (r.status === 'submitted' && r.task_id) url = await pollStudioImage(r.task_id);
        if (!url) throw new Error(r.message || '生成失败');
        return url;
    };

    if (cfg.mode === 'inplace' && node) {
        // 在原节点上追加为新版本
        node._variants = Array.isArray(node._variants) && node._variants.length ? node._variants : (node.url ? [node.url] : []);
        cvUpdateNode(node, { _regen: true, _regenText: '🎨 AI 编辑中…' });
        try {
            const url = await doGen(node);
            node._variants.push(url);
            // 保存编辑信息，便于后续「重生成」用同一指令+参考图
            node._prompt = cfg.prompt; node._refUrls = [refUrl];
            cvUpdateNode(node, { _regen: false, type: 'image', url, _variantIdx: node._variants.length - 1 });
            cvAddAsset({ type: 'image', url, title: title + ' · AI编辑' });
            cvPersist(true);
            toast(`✅ AI 编辑完成（共 ${node._variants.length} 个版本），可用 ‹ › 挑选`, 'ok');
        } catch (e) {
            cvUpdateNode(node, { _regen: false });
            toast('AI 编辑失败：' + (e.message || ''), 'err');
        }
    } else {
        // 生成到新节点（放在参考节点右侧，或画布默认位）
        const base = node || { x: CV._placeX, y: CV._placeY, w: 300, h: 300 };
        const nnode = cvAddNode({
            type: 'image', title: title + ' · AI编辑', badge: 'AI编辑',
            x: (base.x || 0) + ((base.w || 300) + 30), y: base.y || 0,
            w: base.w || 300, h: base.h || 300,
            loading: true, loadingText: '🎨 AI 编辑中…',
            _prompt: cfg.prompt, _refUrls: [refUrl], _flowName: 'AI编辑'
        });
        cvFit();
        try {
            const url = await doGen(nnode);
            cvUpdateNode(nnode, { loading: false, type: 'image', url, _variants: [url], _variantIdx: 0 });
            cvAddAsset({ type: 'image', url, title: nnode.title });
            cvPersist(true);
            cvFit();
            toast('✅ AI 编辑完成，已生成新图', 'ok');
        } catch (e) {
            cvUpdateNode(nnode, { loading: false, type: 'error', text: 'AI 编辑失败：' + (e.message || ''), _prompt: cfg.prompt, _refUrls: [refUrl] });
            toast('AI 编辑失败：' + (e.message || ''), 'err');
        }
    }
}

function cvAiEditDialog(refUrl, allowInplace) {
    return new Promise(resolve => {
        const m = document.createElement('div');
        m.className = 'cv-modal';
        m.innerHTML = `
            <div class="cv-modal-box">
                <div class="cv-modal-head"><h3>🎨 AI 编辑 / 图生图</h3><button id="cvae-x">×</button></div>
                <div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:12px">
                    <img src="${refUrl}" style="width:90px;height:90px;object-fit:cover;border-radius:8px;border:1px solid var(--border);flex-shrink:0">
                    <div style="flex:1;font-size:12px;color:var(--text-muted);line-height:1.5">以这张图为参考，用文字描述你想要的改动：换风格、改背景、加元素、改配色、转插画/写实等。</div>
                </div>
                <label class="cv-modal-label">编辑指令 <span style="color:var(--text-muted);font-weight:400">（越具体越好）</span></label>
                <textarea id="cvae-prompt" class="cv-modal-input" rows="3" placeholder="例：把背景换成黄昏的海边，保留人物；或：转成吉卜力动画风格；或：给画面增加暖色调光晕"></textarea>
                ${allowInplace ? `<label class="cv-modal-label" style="margin-top:12px">生成到</label>
                <select id="cvae-mode" class="cv-modal-input">
                    <option value="new" selected>新建节点（保留原图）</option>
                    <option value="inplace">原节点追加为新版本（可 ‹ › 切换）</option>
                </select>` : ''}
                <div class="cv-modal-foot">
                    <button class="cv-btn-ghost" id="cvae-cancel">取消</button>
                    <button class="cv-btn-primary" id="cvae-ok">🎨 开始生成</button>
                </div>
            </div>`;
        document.body.appendChild(m);
        const modeSel = m.querySelector('#cvae-mode');
        const close = (val) => { m.remove(); resolve(val); };
        m.onclick = (e) => { if (e.target === m) close(null); };
        m.querySelector('#cvae-x').onclick = () => close(null);
        m.querySelector('#cvae-cancel').onclick = () => close(null);
        const ta = m.querySelector('#cvae-prompt');
        setTimeout(() => ta.focus(), 50);
        m.querySelector('#cvae-ok').onclick = () => {
            const prompt = ta.value.trim();
            if (!prompt) { toast('请输入编辑指令', 'err'); return; }
            close({ prompt, mode: modeSel ? modeSel.value : 'new' });
        };
    });
}

// ========== 图片 → 视频（图生视频，真实 mp4） ==========
async function cvImageToVideo(id) {
    const src = CV.nodes.find(n => n.id === id);
    if (!src || !src.url) return;
    const mdl = cvParseModel(CV.models.video);
    const composite = mdl.name + '|' + mdl.version;
    const hasAudio = CV_AUDIO_MODELS.has(composite);
    const isVsModel = mdl.name === 'VS';
    // 弹窗：运动描述 + 时长 + 声音
    const cfg = await cvVideoConfigDialog(hasAudio, isVsModel);
    if (!cfg) return;
    // VS 模型若选了真人素材，则改用 asset:// 作为 image_url
    const useAssetUrl = isVsModel && cfg.assetUrl;
    // 新建视频节点（放在源图右侧）
    const vnode = cvAddNode({
        type: 'video', title: (src.title || '画面') + ' · 视频', badge: '视频',
        x: src.x + (src.w || 300) + 30, y: src.y,
        w: src.w || 320, h: (src.h || 320),
        loading: true, loadingText: '🎬 图生视频中（约1-3分钟）…',
        _srcUrl: useAssetUrl || src.url,
        _vidCfg: { prompt: cfg.prompt || src._prompt || '让画面自然动起来', modelName: mdl.name, modelVersion: mdl.version, duration: cfg.duration, hasAudio, audio: cfg.audio, assetUrl: cfg.assetUrl }
    });
    cvFit();
    try {
        const body = {
            image_url: useAssetUrl || src.url,
            prompt: cfg.prompt || src._prompt || '让画面自然动起来',
            model: 'tencent_vod_aigc',
            model_name: mdl.name, model_version: mdl.version,
            duration: cfg.duration,
            resolution: '720p'
        };
        // VS 模型用素材时，需带 asset_category
        if (useAssetUrl) body.asset_category = 'Image';
        if (hasAudio) body.audio_generation = cfg.audio ? 'true' : 'false';
        const r = await $post('/aigc/video', body, { timeout: 60000 });
        if (r.status === 'error') throw new Error(r.message || '提交失败');
        const taskId = r.task_id || r.job_id;
        if (!taskId) throw new Error('未拿到任务ID');
        const videoUrl = await cvPollVideo(taskId, r.model);
        if (!videoUrl) throw new Error('生成超时');
        cvUpdateNode(vnode, { loading: false, type: 'video', url: videoUrl, _variants: [videoUrl], _variantIdx: 0 });
        cvAddAsset({ type: 'video', url: videoUrl, title: vnode.title });
        cvPersist(true);
        cvFit();
        cvBotMsg(`「${src.title || '画面'}」的视频生成好啦 🎬${hasAudio && cfg.audio ? '（含声音 🔊）' : ''}\n可以点视频下方「🎬 剪短片」把多个视频拼成完整短片。`);
    } catch (e) {
        cvUpdateNode(vnode, { loading: false, type: 'error', text: '视频生成失败：' + (e.message || ''), _prompt: '' });
        toast('视频生成失败：' + (e.message || ''), 'err');
    }
}

// ========== 批量图生视频（用已有分镜图批量生成分镜视频） ==========
// imgIds: 图片节点 id 数组；不传则用当前选中/整组/全部图片
async function cvBatchImageToVideo(imgIds) {
    if (CV.busy) { toast('正在忙，请稍候…', 'err'); return; }
    // 收集候选图片节点
    let ids = imgIds && imgIds.length ? imgIds.slice() : [];
    if (!ids.length) ids = [...(CV._sel || [])];
    if (!ids.length) ids = CV.nodes.filter(n => n.type === 'image' && n.url).map(n => n.id);
    // 过滤出真正有图的 image 节点，并按画布位置排序（上→下、左→右）
    const imgs = ids.map(id => CV.nodes.find(n => String(n.id) === String(id)))
        .filter(n => n && n.type === 'image' && n.url && !n.loading)
        .sort((a, b) => (a.y - b.y) || (a.x - b.x));
    if (!imgs.length) { toast('没有可用的分镜图（请先生成/选中图片）', 'err'); return; }

    const mdl = cvParseModel(CV.models.video);
    const composite = mdl.name + '|' + mdl.version;
    const hasAudio = CV_AUDIO_MODELS.has(composite);
    const isVsModel = mdl.name === 'VS';
    // 共享一次配置弹窗
    const cfg = await cvBatchVideoConfigDialog(imgs.length, hasAudio, isVsModel);
    if (!cfg) return;
    // VS 模型若选了真人素材，则每张分镜图都用同一个 asset:// 覆盖
    const useAssetUrl = isVsModel && cfg.assetUrl;

    CV.busy = true;
    if (typeof cvBotMsg === 'function' && document.getElementById('cv-guide-body')) {
        cvBotMsg(`开始把 ${imgs.length} 张分镜图批量生成分镜视频 🎬${hasAudio && cfg.audio ? '（含声音 🔊）' : ''}${useAssetUrl ? '（使用真人素材 🪪）' : ''}\n每段约 1-3 分钟，完成后可「🎬 剪短片」拼成完整短片。`, false);
    }
    // 先给每张图在其下方铺一个 loading 视频占位节点
    const tasks = imgs.map((src, i) => {
        const vnode = cvAddNode({
            type: 'video', title: (src.title || ('分镜' + (i + 1))) + ' · 视频', badge: '视频',
            x: src.x, y: src.y + (src.h || 320) + 30,
            w: src.w || 320, h: src.h || 320,
            loading: true, loadingText: '排队中…',
            _srcUrl: useAssetUrl || src.url,
            _vidCfg: { prompt: cfg.prompt || src._prompt || '让画面自然动起来', modelName: mdl.name, modelVersion: mdl.version, duration: cfg.duration, hasAudio, audio: cfg.audio, assetUrl: cfg.assetUrl }
        });
        return { src, vnode };
    });
    setTimeout(cvFit, 200);

    const CONCURRENCY = 2;   // 视频任务重，限并发 2
    let ok = 0, done = 0, idx = 0;
    const total = tasks.length;
    const sub = document.getElementById('cv-guide-sub');
    async function worker() {
        while (idx < tasks.length) {
            const my = idx++;
            const { src, vnode } = tasks[my];
            cvUpdateNode(vnode, { loading: true, loadingText: '🎬 图生视频中（约1-3分钟）…' });
            try {
                const body = {
                    image_url: useAssetUrl || src.url,
                    prompt: cfg.prompt || src._prompt || '让画面自然动起来',
                    model: 'tencent_vod_aigc',
                    model_name: mdl.name, model_version: mdl.version,
                    duration: cfg.duration,
                    resolution: '720p'
                };
                if (useAssetUrl) body.asset_category = 'Image';
                if (hasAudio) body.audio_generation = cfg.audio ? 'true' : 'false';
                const r = await $post('/aigc/video', body, { timeout: 60000 });
                if (r.status === 'error') throw new Error(r.message || '提交失败');
                const taskId = r.task_id || r.job_id;
                if (!taskId) throw new Error('未拿到任务ID');
                const videoUrl = await cvPollVideo(taskId, r.model);
                if (!videoUrl) throw new Error('生成超时');
                cvUpdateNode(vnode, { loading: false, type: 'video', url: videoUrl, _variants: [videoUrl], _variantIdx: 0 });
                cvAddAsset({ type: 'video', url: videoUrl, title: vnode.title });
                ok++;
            } catch (e) {
                cvUpdateNode(vnode, { loading: false, type: 'error', text: '视频失败：' + (e.message || ''), _prompt: '' });
            }
            done++;
            if (sub) sub.textContent = `分镜视频生成中… ${done}/${total}`;
            cvPersist(true);
        }
    }
    const workers = [];
    for (let i = 0; i < Math.min(CONCURRENCY, tasks.length); i++) workers.push(worker());
    await Promise.all(workers);
    CV.busy = false;
    if (sub) sub.textContent = '漫剧制作中';
    cvFit();
    if (typeof cvBotMsg === 'function' && document.getElementById('cv-guide-body')) {
        cvBotMsg(`分镜视频生成完成 🎉 成功 ${ok}/${total} 段。\n可以点任意视频「✂️ 编辑」微调，或「🎬 剪短片」把它们拼成一个完整短片。`, false);
    }
    toast(`✅ 分镜视频完成 ${ok}/${total}`, ok ? 'ok' : 'err');
    return ok;
}

// 批量图生视频的共享配置弹窗
function cvBatchVideoConfigDialog(count, hasAudio, isVsModel) {
    return new Promise(resolve => {
        const materials = (typeof vsGetMaterials === 'function') ? vsGetMaterials() : [];
        const m = document.createElement('div');
        m.className = 'cv-modal';
        m.innerHTML = `
            <div class="cv-modal-box">
                <div class="cv-modal-head"><h3>🎬 批量生成分镜视频（${count} 段）</h3><button id="cvbv-x">×</button></div>
                <div style="font-size:12px;color:var(--text-muted);margin:-4px 0 10px">将把选中的 ${count} 张分镜图逐一转成动态视频，以下设置对全部片段生效。</div>
                <label class="cv-modal-label">统一画面动态描述（可选）</label>
                <textarea id="cvbv-prompt" class="cv-modal-input" rows="2" placeholder="例：镜头缓缓推进，人物轻微动作，光影流动（留空则按各分镜内容自动运动）"></textarea>
                <label class="cv-modal-label">每段时长</label>
                <select id="cvbv-dur" class="cv-modal-input">
                    <option value="5" selected>5 秒</option>
                    <option value="3">3 秒</option>
                    <option value="8">8 秒</option>
                    <option value="10">10 秒</option>
                </select>
                ${isVsModel ? `
                <div style="margin-top:12px;padding:10px;background:rgba(46,196,182,0.08);border:1px solid #2ec4b633;border-radius:6px">
                    <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--text-secondary);cursor:pointer">
                        <input type="checkbox" id="cvbv-use-asset" ${materials.length ? '' : 'disabled'}> 🪹 批量使用真人素材（覆盖每张分镜图）
                    </label>
                    ${materials.length ? `
                    <select id="cvbv-asset" style="margin-top:6px;width:100%;padding:6px;border:1px solid var(--border);border-radius:4px;font-size:12px;display:none">
                        ${materials.map(m => `<option value="${m.assetUrl}">${escapeHtml(m.name || '素材')} · ${m.isReal ? '🟢真人' : '⚪虚拟'} · ${escapeHtml(m.assetUrl)}</option>`).join('')}
                    </select>` : `<p style="margin:6px 0 0;font-size:11px;color:var(--text-muted)">暂无已验证素材 · 去「素材库 → 真人素材库」创建</p>`}
                </div>` : ''}
                ${hasAudio ? `<label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;color:var(--text-secondary);cursor:pointer"><input type="checkbox" id="cvbv-audio" checked> 🔊 生成声音（音画同出）</label>` : `<div style="margin-top:10px;font-size:12px;color:var(--text-muted)">当前视频模型不支持音画同出，如需带声音请在下方模型栏选 🔊 VS / 可灵等</div>`}
                <div class="cv-modal-foot">
                    <button class="cv-btn-ghost" id="cvbv-cancel">取消</button>
                    <button class="cv-btn-primary" id="cvbv-ok">开始批量生成</button>
                </div>
            </div>`;
        document.body.appendChild(m);
        const cb = m.querySelector('#cvbv-use-asset');
        const sel = m.querySelector('#cvbv-asset');
        if (cb && sel) {
            cb.onchange = () => { sel.style.display = cb.checked ? 'block' : 'none'; };
        }
        const close = (val) => { m.remove(); resolve(val); };
        m.onclick = (e) => { if (e.target === m) close(null); };
        m.querySelector('#cvbv-x').onclick = () => close(null);
        m.querySelector('#cvbv-cancel').onclick = () => close(null);
        m.querySelector('#cvbv-ok').onclick = () => {
            const useAsset = cb && cb.checked && sel && sel.value;
            close({
                prompt: m.querySelector('#cvbv-prompt').value.trim(),
                duration: parseInt(m.querySelector('#cvbv-dur').value) || 5,
                audio: hasAudio ? m.querySelector('#cvbv-audio').checked : false,
                assetUrl: useAsset || null,
            });
        };
    });
}

// 收集某个组内的图片节点并批量转视频
function cvGroupToVideos(gid) {
    const g = CV.groups.find(x => x.id === gid);
    if (!g) return;
    const imgIds = g.nodeIds.filter(id => {
        const n = CV.nodes.find(x => x.id === id);
        return n && n.type === 'image' && n.url;
    });
    if (!imgIds.length) { toast('该组内没有可用的分镜图', 'err'); return; }
    cvBatchImageToVideo(imgIds);
}

// 轮询视频任务
async function cvPollVideo(taskId, model, maxTries) {
    const tries = maxTries || 100;  // 100×3s = 5 分钟
    const mdl = model || 'tencent_vod_aigc';
    for (let i = 0; i < tries; i++) {
        await new Promise(r => setTimeout(r, 3000));
        try {
            const s = await $get(`/aigc/video/status?task_id=${encodeURIComponent(taskId)}&model=${encodeURIComponent(mdl)}`);
            const st = (s.status || '').toString().toUpperCase();
            const url = s.video_url || s.result_url;
            if ((st === 'FINISH' || st === 'SUCCEEDED' || st === 'SUCCESS' || s.status === 'success') && url) return url;
            if (st === 'FAIL' || st === 'FAILED' || st === 'ABORTED' || st === 'ERROR') {
                // 后端会带上可读的中文失败原因（如内容审核拦截），优先透传
                throw new Error(s.message || '视频生成失败');
            }
        } catch (e) {
            if ((e.message || '').includes('生成失败') || (e.message || '').includes('审核') || (e.message || '').includes('拦截')) throw e;
        }
    }
    throw new Error('视频生成超时');
}

// 视频生成配置弹窗
function cvVideoConfigDialog(hasAudio, isVsModel) {
    return new Promise(resolve => {
        // VS 模型：列出已验证的真人素材
        const materials = (typeof vsGetMaterials === 'function') ? vsGetMaterials() : [];
        const m = document.createElement('div');
        m.className = 'cv-modal';
        m.innerHTML = `
            <div class="cv-modal-box">
                <div class="cv-modal-head"><h3>🎬 图生视频</h3><button id="cvv-x">×</button></div>
                <label class="cv-modal-label">画面动态描述（可选）</label>
                <textarea id="cvv-prompt" class="cv-modal-input" rows="2" placeholder="例：镜头缓缓推进，人物转头微笑，头发飘动"></textarea>
                <label class="cv-modal-label">视频时长</label>
                <select id="cvv-dur" class="cv-modal-input">
                    <option value="5" selected>5 秒</option>
                    <option value="3">3 秒</option>
                    <option value="8">8 秒</option>
                    <option value="10">10 秒</option>
                </select>
                ${isVsModel ? `
                <div style="margin-top:12px;padding:10px;background:rgba(46,196,182,0.08);border:1px solid #2ec4b633;border-radius:6px">
                    <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--text-secondary);cursor:pointer">
                        <input type="checkbox" id="cvv-use-asset" ${materials.length ? '' : 'disabled'}> 🪪 使用真人素材（asset://）
                    </label>
                    ${materials.length ? `
                    <select id="cvv-asset" style="margin-top:6px;width:100%;padding:6px;border:1px solid var(--border);border-radius:4px;font-size:12px;display:none">
                        ${materials.map(m => `<option value="${m.assetUrl}">${escapeHtml(m.name || '素材')} · ${m.isReal ? '🟢真人' : '⚪虚拟'} · ${escapeHtml(m.assetUrl)}</option>`).join('')}
                    </select>` : `<p style="margin:6px 0 0;font-size:11px;color:var(--text-muted)">暂无已验证素材 · 去「素材库 → 真人素材库」创建</p>`}
                </div>` : ''}
                ${hasAudio ? `<label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;color:var(--text-secondary);cursor:pointer"><input type="checkbox" id="cvv-audio" checked> 🔊 生成声音（音画同出）</label>` : `<div style="margin-top:10px;font-size:12px;color:var(--text-muted)">当前视频模型不支持音画同出，如需带声音请在下方模型栏选 🔊 VS / 可灵等</div>`}
                <div class="cv-modal-foot">
                    <button class="cv-btn-ghost" id="cvv-cancel">取消</button>
                    <button class="cv-btn-primary" id="cvv-ok">开始生成</button>
                </div>
            </div>`;
        document.body.appendChild(m);
        // 素材选择联动
        const cb = m.querySelector('#cvv-use-asset');
        const sel = m.querySelector('#cvv-asset');
        if (cb && sel) {
            cb.onchange = () => { sel.style.display = cb.checked ? 'block' : 'none'; };
        }
        const close = (val) => { m.remove(); resolve(val); };
        m.onclick = (e) => { if (e.target === m) close(null); };
        m.querySelector('#cvv-x').onclick = () => close(null);
        m.querySelector('#cvv-cancel').onclick = () => close(null);
        m.querySelector('#cvv-ok').onclick = () => {
            const useAsset = cb && cb.checked && sel && sel.value;
            close({
                prompt: m.querySelector('#cvv-prompt').value.trim(),
                duration: parseInt(m.querySelector('#cvv-dur').value) || 5,
                audio: hasAudio ? m.querySelector('#cvv-audio').checked : false,
                assetUrl: useAsset || null,
            });
        };
    });
}

// ========== 视频编辑（裁剪/变速/静音） ==========
async function cvEditVideo(id) {
    const node = CV.nodes.find(n => n.id === id);
    if (!node || !node.url) return;
    const cfg = await cvEditVideoDialog();
    if (!cfg) return;
    const orig = node.url, origTitle = node.title;
    cvUpdateNode(node, { loading: true, loadingText: '✂️ 处理视频中…' });
    try {
        const payload = { url: orig };
        // 后端要求 trim: [start, end]
        if (cfg.end && cfg.end > (cfg.start || 0)) {
            payload.trim = [cfg.start || 0, cfg.end];
        } else if (cfg.start) {
            // 只给了起点：需要结束时间，用一个较大值兜底由 ffmpeg 截断
            payload.trim = [cfg.start, cfg.start + 3600];
        }
        if (cfg.speed && cfg.speed !== 1) payload.speed = cfg.speed;
        if (cfg.mute) payload.mute = true;
        const r = await $post('/edit/video', payload, { timeout: 300000 });
        if (r.status !== 'success' || !r.url) throw new Error(r.message || '处理失败');
        cvUpdateNode(node, { loading: false, type: 'video', url: r.url });
        cvAddAsset({ type: 'video', url: r.url, title: origTitle + ' · 已剪辑' });
        cvPersist(true);
        toast('✅ 视频编辑完成', 'ok');
    } catch (e) {
        cvUpdateNode(node, { loading: false, type: 'video', url: orig });
        toast('视频编辑失败：' + (e.message || ''), 'err');
    }
}

function cvEditVideoDialog() {
    return new Promise(resolve => {
        const m = document.createElement('div');
        m.className = 'cv-modal';
        m.innerHTML = `
            <div class="cv-modal-box">
                <div class="cv-modal-head"><h3>✂️ 编辑视频</h3><button id="cve-x">×</button></div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                    <div><label class="cv-modal-label">起始秒（可空）</label><input id="cve-start" class="cv-modal-input" type="number" min="0" step="0.1" placeholder="0"></div>
                    <div><label class="cv-modal-label">结束秒（可空）</label><input id="cve-end" class="cv-modal-input" type="number" min="0" step="0.1" placeholder="不填=到结尾"></div>
                </div>
                <label class="cv-modal-label">变速</label>
                <select id="cve-speed" class="cv-modal-input">
                    <option value="1" selected>正常 1x</option>
                    <option value="0.5">慢放 0.5x</option>
                    <option value="1.5">加速 1.5x</option>
                    <option value="2">加速 2x</option>
                </select>
                <label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;color:var(--text-secondary);cursor:pointer"><input type="checkbox" id="cve-mute"> 🔇 去掉原声</label>
                <div class="cv-modal-foot">
                    <button class="cv-btn-ghost" id="cve-cancel">取消</button>
                    <button class="cv-btn-primary" id="cve-ok">应用</button>
                </div>
            </div>`;
        document.body.appendChild(m);
        const close = (val) => { m.remove(); resolve(val); };
        m.onclick = (e) => { if (e.target === m) close(null); };
        m.querySelector('#cve-x').onclick = () => close(null);
        m.querySelector('#cve-cancel').onclick = () => close(null);
        m.querySelector('#cve-ok').onclick = () => {
            const s = parseFloat(m.querySelector('#cve-start').value);
            const e = parseFloat(m.querySelector('#cve-end').value);
            close({
                start: isNaN(s) ? 0 : s,
                end: isNaN(e) ? 0 : e,
                speed: parseFloat(m.querySelector('#cve-speed').value) || 1,
                mute: m.querySelector('#cve-mute').checked
            });
        };
    });
}

// ========== 剪成完整短片（多视频拼接） ==========
// preset: 可选，[{id,url,title}]，来自剪辑篮时按其顺序预置；否则取画布全部视频
function cvOpenConcat(seedId, preset) {
    let ordered;
    if (Array.isArray(preset) && preset.length) {
        ordered = preset;
    } else {
        const videos = CV.nodes.filter(n => n.type === 'video' && n.url);
        if (videos.length < 1) { toast('画布上还没有视频', 'err'); return; }
        // 默认按画布位置排序（从上到下、从左到右）
        ordered = videos.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
    }
    const m = document.createElement('div');
    m.className = 'cv-modal';
    m.id = 'cv-concat-modal';
    m.innerHTML = `
        <div class="cv-modal-box" style="max-width:520px">
            <div class="cv-modal-head"><h3>🎬 剪成完整短片</h3><button onclick="document.getElementById('cv-concat-modal').remove()">×</button></div>
            <p style="font-size:12px;color:var(--text-muted);margin:0 0 8px">选择并排序要拼接的视频片段（至少 2 个）：</p>
            <div class="cv-clip-list" id="cv-clip-list"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                <div><label class="cv-modal-label">转场</label>
                    <select id="cv-concat-trans" class="cv-modal-input">
                        <option value="none" selected>硬切（无转场）</option>
                        <option value="fade">淡入淡出</option>
                        <option value="black">黑场过渡</option>
                    </select>
                </div>
                <div><label class="cv-modal-label">分辨率</label>
                    <select id="cv-concat-res" class="cv-modal-input">
                        <option value="720p" selected>720p</option>
                        <option value="1080p">1080p</option>
                        <option value="480p">480p</option>
                    </select>
                </div>
            </div>
            <label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;color:var(--text-secondary);cursor:pointer"><input type="checkbox" id="cv-concat-mute"> 🔇 去掉所有原声</label>
            <div class="cv-modal-foot">
                <span id="cv-concat-status" style="flex:1;font-size:12px;color:var(--text-muted)"></span>
                <button class="cv-btn-ghost" onclick="document.getElementById('cv-concat-modal').remove()">取消</button>
                <button class="cv-btn-primary" id="cv-concat-go" onclick="cvDoConcat()">开始拼接</button>
            </div>
        </div>`;
    document.body.appendChild(m);
    // 拼接选择列表数据
    CV._concatPool = ordered.map(n => ({ id: n.id, url: n.url, title: n.title, sel: true }));
    cvRenderClipList();
}

function cvRenderClipList() {
    const box = document.getElementById('cv-clip-list');
    if (!box) return;
    const pool = CV._concatPool || [];
    box.innerHTML = pool.map((c, i) => `
        <div class="cv-clip-row">
            <input type="checkbox" ${c.sel ? 'checked' : ''} onchange="cvToggleClip(${i})">
            <video src="${c.url}" muted preload="metadata"></video>
            <span class="nm" title="${escapeHtml(c.title)}">${i + 1}. ${escapeHtml(c.title)}</span>
            <span class="ord">
                <button onclick="cvMoveClip(${i},-1)" ${i === 0 ? 'disabled' : ''}>▲</button>
                <button onclick="cvMoveClip(${i},1)" ${i === pool.length - 1 ? 'disabled' : ''}>▼</button>
            </span>
        </div>`).join('');
}

function cvToggleClip(i) { if (CV._concatPool[i]) CV._concatPool[i].sel = !CV._concatPool[i].sel; }
function cvMoveClip(i, dir) {
    const pool = CV._concatPool; const j = i + dir;
    if (j < 0 || j >= pool.length) return;
    [pool[i], pool[j]] = [pool[j], pool[i]];
    cvRenderClipList();
}

async function cvDoConcat() {
    const pool = (CV._concatPool || []).filter(c => c.sel);
    if (pool.length < 2) { toast('至少选择 2 个视频片段', 'err'); return; }
    const statusEl = document.getElementById('cv-concat-status');
    const btn = document.getElementById('cv-concat-go');
    if (statusEl) statusEl.textContent = '⏳ 拼接中（1-3分钟）…';
    if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; }
    try {
        const r = await $post('/edit/video-concat', {
            urls: pool.map(c => c.url),
            resolution: document.getElementById('cv-concat-res')?.value || '720p',
            transition: document.getElementById('cv-concat-trans')?.value || 'none',
            transition_duration: 0.5,
            mute_original: document.getElementById('cv-concat-mute')?.checked || false,
        }, { timeout: 420000 });
        if (r.status !== 'success' || !r.url) throw new Error(r.message || '拼接失败');
        document.getElementById('cv-concat-modal')?.remove();
        // 完整短片落到画布（较大节点）
        const node = cvAddNode({
            type: 'video', title: '🎬 完整短片', badge: '短片',
            w: 480, h: 300, url: r.url, loading: false
        });
        cvRenderNode(node);
        cvAddAsset({ type: 'video', url: r.url, title: '完整短片' });
        cvPersist(true);
        cvFit();
        toast(`✅ 短片拼接完成！${r.clips || pool.length} 段 · ${r.duration || ''}s`, 'ok');
        cvBotMsg(`完整短片剪好了 🎉 已落到画布并存入素材库。点视频可全屏预览。`);
    } catch (e) {
        if (statusEl) statusEl.textContent = '';
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
        toast('拼接失败：' + (e.message || ''), 'err');
    }
}

// ============ 一键成片（配音 + 字幕 + 平滑过渡） ============
const CV_VOICES = [
    { id: 'yunxi', name: '云希（男·年轻）' },
    { id: 'yunjian', name: '云健（男·沉稳）' },
    { id: 'yunyang', name: '云扬（男·播报）' },
    { id: 'yunxia', name: '云夏（男·温暖）' },
    { id: 'xiaoxiao', name: '晓晓（女·温柔）' },
    { id: 'xiaoyi', name: '晓伊（女·活泼）' },
    { id: 'xiaobei', name: '晓北（女·东北）' },
    { id: 'hiugaai', name: '晓佳（粤语·女）' },
    { id: 'wanlung', name: '云龙（粤语·男）' },
];

// 打开一键成片弹窗；自动把分镜文案回填到每段字幕+旁白
// preset: 可选，[{id,url,title}]，来自剪辑篮时按其顺序预置；否则取画布全部视频
function cvOpenFilm(seedId, preset) {
    let ordered;
    if (Array.isArray(preset) && preset.length) {
        ordered = preset;
    } else {
        const videos = CV.nodes.filter(n => n.type === 'video' && n.url);
        if (videos.length < 1) { toast('画布上还没有视频，先把分镜图「▶ 生成视频」', 'err'); return; }
        ordered = videos.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
    }
    const shots = CV._comicShots || [];
    // 为每段猜测对应的分镜文案：优先节点 _vidCfg.prompt 关联的分镜序号，否则按顺序取 shots
    CV._filmPool = ordered.map((n, idx) => {
        let text = '';
        // 从标题里解析「分镜N」序号
        const mt = String(n.title || '').match(/分镜\s*(\d+)/);
        if (mt) { const si = parseInt(mt[1]) - 1; if (shots[si]) text = shots[si]; }
        if (!text && shots[idx]) text = shots[idx];
        text = (text || '').replace(/\s+/g, '').slice(0, 40);
        return { id: n.id, url: n.url, title: n.title || ('片段' + (idx + 1)),
                 subtitle: text, narration: text, sel: true };
    });

    const voiceOpts = CV_VOICES.map(v => `<option value="${v.id}"${v.id === 'yunxi' ? ' selected' : ''}>${v.name}</option>`).join('');
    const m = document.createElement('div');
    m.className = 'cv-modal';
    m.id = 'cv-film-modal';
    m.innerHTML = `
        <div class="cv-modal-box" style="max-width:640px">
            <div class="cv-modal-head"><h3>🎬 一键成片（配音+字幕+过渡）</h3><button onclick="document.getElementById('cv-film-modal').remove()">×</button></div>
            <p style="font-size:12px;color:var(--text-muted);margin:0 0 8px">每段可编辑<b>字幕</b>（烧录到画面）与<b>旁白</b>（生成配音，留空则不配音）。已按画布顺序自动填入分镜文案，可修改：</p>
            <div class="cv-film-list" id="cv-film-list"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
                <div><label class="cv-modal-label">配音音色</label>
                    <select id="cv-film-voice" class="cv-modal-input">${voiceOpts}</select>
                </div>
                <div><label class="cv-modal-label">转场</label>
                    <select id="cv-film-trans" class="cv-modal-input">
                        <option value="fade" selected>平滑过渡</option>
                        <option value="none">硬切</option>
                    </select>
                </div>
                <div><label class="cv-modal-label">分辨率</label>
                    <select id="cv-film-res" class="cv-modal-input">
                        <option value="720p" selected>720p</option>
                        <option value="1080p">1080p</option>
                        <option value="480p">480p</option>
                    </select>
                </div>
            </div>
            <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:12px">
                <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--text-secondary);cursor:pointer"><input type="checkbox" id="cv-film-sub" checked> 📝 烧录字幕</label>
                <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--text-secondary);cursor:pointer"><input type="checkbox" id="cv-film-bgm-on"> 🎵 加背景音乐</label>
                <input type="text" id="cv-film-bgm-url" class="cv-modal-input" placeholder="BGM 音频 URL（可选）" style="flex:1;min-width:160px;display:none">
            </div>
            <div class="cv-modal-foot">
                <span id="cv-film-status" style="flex:1;font-size:12px;color:var(--text-muted)"></span>
                <button class="cv-btn-ghost" onclick="document.getElementById('cv-film-modal').remove()">取消</button>
                <button class="cv-btn-primary" id="cv-film-go" onclick="cvDoFilm()">🎬 生成成片</button>
            </div>
        </div>`;
    document.body.appendChild(m);
    document.getElementById('cv-film-bgm-on').addEventListener('change', (e) => {
        document.getElementById('cv-film-bgm-url').style.display = e.target.checked ? 'block' : 'none';
    });
    cvRenderFilmList();
}

function cvRenderFilmList() {
    const box = document.getElementById('cv-film-list');
    if (!box) return;
    const pool = CV._filmPool || [];
    box.innerHTML = pool.map((c, i) => `
        <div class="cv-film-seg">
            <div class="thumb">
                <label style="display:flex;align-items:center;gap:4px;font-size:11px;color:var(--text-muted);cursor:pointer;justify-content:center">
                    <input type="checkbox" ${c.sel ? 'checked' : ''} onchange="cvFilmToggle(${i})"> 用
                </label>
                <video src="${c.url}" muted preload="metadata"></video>
                <span class="ord">
                    <button onclick="cvFilmMove(${i},-1)" ${i === 0 ? 'disabled' : ''}>▲</button>
                    <button onclick="cvFilmMove(${i},1)" ${i === pool.length - 1 ? 'disabled' : ''}>▼</button>
                </span>
            </div>
            <div class="fields">
                <span class="seg-idx">第 ${i + 1} 段 · ${escapeHtml(c.title)}</span>
                <div class="fld-label">📝 字幕（画面文字）</div>
                <textarea rows="2" oninput="cvFilmEdit(${i},'subtitle',this.value)" placeholder="该段画面上显示的字幕…">${escapeHtml(c.subtitle)}</textarea>
                <div class="fld-label">🎙️ 旁白（生成配音，留空不配音）</div>
                <textarea rows="2" oninput="cvFilmEdit(${i},'narration',this.value)" placeholder="该段朗读的旁白，可与字幕不同…">${escapeHtml(c.narration)}</textarea>
            </div>
        </div>`).join('');
}

function cvFilmToggle(i) { if (CV._filmPool[i]) CV._filmPool[i].sel = !CV._filmPool[i].sel; }
function cvFilmEdit(i, k, v) { if (CV._filmPool[i]) CV._filmPool[i][k] = v; }
function cvFilmMove(i, dir) {
    const pool = CV._filmPool; const j = i + dir;
    if (j < 0 || j >= pool.length) return;
    [pool[i], pool[j]] = [pool[j], pool[i]];
    cvRenderFilmList();
}

async function cvDoFilm() {
    const pool = (CV._filmPool || []).filter(c => c.sel);
    if (pool.length < 1) { toast('至少选择 1 段视频', 'err'); return; }
    const statusEl = document.getElementById('cv-film-status');
    const btn = document.getElementById('cv-film-go');
    const bgmOn = document.getElementById('cv-film-bgm-on')?.checked;
    const bgmUrl = bgmOn ? (document.getElementById('cv-film-bgm-url')?.value || '').trim() : '';
    if (statusEl) statusEl.textContent = '⏳ 配音+字幕+合成中（约 1-4 分钟）…';
    if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; }
    try {
        const r = await $post('/edit/storyboard-film', {
            segments: pool.map(c => ({ url: c.url, subtitle: c.subtitle || '', narration: c.narration || '' })),
            voice_id: document.getElementById('cv-film-voice')?.value || 'yunxi',
            resolution: document.getElementById('cv-film-res')?.value || '720p',
            transition: document.getElementById('cv-film-trans')?.value || 'fade',
            transition_duration: 0.5,
            subtitle_enabled: document.getElementById('cv-film-sub')?.checked !== false,
            bgm_url: bgmUrl,
            bgm_volume: 0.2,
        }, { timeout: 600000 });
        if (r.status !== 'success' || !r.url) throw new Error(r.message || '成片失败');
        document.getElementById('cv-film-modal')?.remove();
        const node = cvAddNode({
            type: 'video', title: '🎬 成片（含配音字幕）', badge: '成片',
            w: 480, h: 300, url: r.url, loading: false
        });
        cvRenderNode(node);
        cvAddAsset({ type: 'video', url: r.url, title: '成片（配音字幕）' });
        cvPersist(true);
        cvFit();
        toast(`✅ 成片完成！${r.clips || pool.length} 段 · ${r.duration || ''}s`, 'ok');
        cvBotMsg(`成片完成 🎉 已合成 ${r.clips || pool.length} 段（含配音+字幕+平滑过渡），落到画布并存入素材库。点视频可全屏预览。`);
    } catch (e) {
        if (statusEl) statusEl.textContent = '';
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
        toast('成片失败：' + (e.message || ''), 'err');
    }
}

// ---------- 向导消息渲染 ----------
// 轻量 Markdown（**加粗** / `代码` / 换行），先转义再替换，防 XSS
function cvMdInline(text) {
    let h = escapeHtml(text);
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
    return h;
}

// record: 是否写入会话历史（默认 true；脚本化流程的固定提示可传 false 避免污染上下文）
function cvBotMsg(text, record) {
    const body = document.getElementById('cv-guide-body');
    const m = document.createElement('div');
    m.className = 'cv-msg bot';
    m.innerHTML = `<div class="bubble">${cvMdInline(text)}</div>`;
    body.appendChild(m);
    cvScrollGuide();
    if (record !== false) { CV.chat.push({ role: 'assistant', content: text, at: Date.now() }); cvPersist(); }
    return m;
}

function cvMeMsg(text, record) {
    const body = document.getElementById('cv-guide-body');
    const m = document.createElement('div');
    m.className = 'cv-msg me';
    m.innerHTML = `<div class="bubble">${cvMdInline(text)}</div>`;
    body.appendChild(m);
    cvScrollGuide();
    if (record !== false) { CV.chat.push({ role: 'user', content: text, at: Date.now() }); cvPersist(); }
    return m;
}

function cvScrollGuide() {
    const body = document.getElementById('cv-guide-body');
    if (body) setTimeout(() => { body.scrollTop = body.scrollHeight; }, 30);
}

// ============ AI 对话式创作引擎（后台 VOD 默认生文模型 + 历史材料 + 会话记忆） ============

// 汇总当前项目「历史材料」，作为上下文喂给模型（剧本/主角/素材/画布节点）
function cvBuildMaterialContext() {
    const p = (CV.pid && CVP.get(CV.pid)) || {};
    const lines = [];
    if (p.name) lines.push(`当前项目：${p.name}（类型：${p.type || 'free'}）`);
    if (p.script) lines.push(`已有剧本：\n${String(p.script).slice(0, 800)}`);
    if (p.heroUrl || CV.answers._heroUrl) lines.push('已有主角定妆图（角色一致性锚点），后续分镜应保持该形象。');
    // 画布现有节点摘要
    const imgs = CV.nodes.filter(n => n.type === 'image' && n.url);
    const vids = CV.nodes.filter(n => n.type === 'video' && n.url);
    const txts = CV.nodes.filter(n => n.type === 'text' && n.text);
    if (imgs.length || vids.length) lines.push(`画布现有素材：${imgs.length} 张图片、${vids.length} 段视频。`);
    if (imgs.length) lines.push('图片画面清单：' + imgs.slice(0, 12).map(n => n.title || '画面').join('、'));
    if (txts.length) lines.push('画布文本节点：' + txts.slice(0, 3).map(n => String(n.text).slice(0, 120)).join(' / '));
    // 项目素材库
    const assets = (p.assets || []);
    if (assets.length) lines.push(`项目素材库共 ${assets.length} 项可复用。`);
    if (CV.answers && Object.keys(CV.answers).length) {
        const a = CV.answers;
        const kv = ['theme','style','role','panels','product','tone','scene'].filter(k => a[k]).map(k => `${k}=${a[k]}`);
        if (kv.length) lines.push('已收集创作要素：' + kv.join('，'));
    }
    lines.push(`当前生成模型：图片=${(CV.models.image||'').split('|')[0]}，视频=${(CV.models.video||'').split('|')[0]}。`);
    return lines.length ? lines.join('\n') : '（当前项目暂无历史素材）';
}

// 系统人设：告诉模型它是画布创作助手，并约定「生成动作」协议
function cvChatSystemPrompt() {
    return [
        '你是「HOT AI」无限画布里的 AI 创作向导，帮助用户在画布上完成漫剧、广告、电商详情页等视觉内容的创作。',
        '你的能力：与用户多轮沟通创意 → 帮他构思剧本/文案/分镜脚本 → 生成可直接出图的提示词。真正的图片/视频由画布生成引擎完成，你负责创意和提示词。',
        '',
        '【回复要求】',
        '1. 用中文，口语化、简洁，像一个懂行的创作搭档。适当用 **加粗** 强调重点。',
        '2. 充分利用下方「项目历史材料」，基于用户已有的剧本、主角、素材继续创作，不要凭空重来。',
        '3. 当且仅当你已经和用户把画面内容想清楚、可以出图时，在回复末尾附一个生成指令块（用户点按钮才会真正生成，不会自动扣费）：',
        '[[GEN]]{"type":"images","badge":"分镜","items":[{"label":"分镜1","prompt":"英文出图提示词，画面感强"},{"label":"分镜2","prompt":"..."}]}[[/GEN]]',
        '   - prompt 用英文、具体、含画风与镜头；label 用简短中文。若涉及主角，务必在每条 prompt 里描述同一主角外形以保持一致。',
        '   - 只有确实要出图时才输出该块；纯聊天/追问需求时不要输出。一次对话最多输出一个 [[GEN]] 块。',
        '4. 当用户想「用已有的分镜图/画布上现有的图生成分镜视频」时，不要重新出图，改为输出视频动作块（会把画布上已有的分镜图逐一转成动态视频）：',
        '[[GEN]]{"type":"videos","badge":"视频"}[[/GEN]]',
        '   - 该块无需 items；识别到用户意图是「把已有素材/分镜图做成视频/分镜视频」时才输出。',
        '5. 不要解释这些指令块的存在，也不要在正文里贴出 JSON。'
    ].join('\n');
}

// 组装发给模型的 messages：system + 材料上下文 + 最近会话历史
function cvBuildChatMessages() {
    const msgs = [{ role: 'system', content: cvChatSystemPrompt() }];
    msgs.push({ role: 'system', content: '【项目历史材料】\n' + cvBuildMaterialContext() });
    // 最近 16 条对话，控制 token
    const hist = (CV.chat || []).slice(-16);
    hist.forEach(m => { if (m.role === 'user' || m.role === 'assistant') msgs.push({ role: m.role, content: m.content }); });
    return msgs;
}

// 解析 AI 回复里的 [[GEN]]...[[/GEN]] 指令块，返回 {clean, action}
function cvParseChatActions(text) {
    const re = /\[\[GEN\]\]([\s\S]*?)\[\[\/GEN\]\]/;
    const m = text.match(re);
    if (!m) return { clean: text.trim(), action: null };
    let action = null;
    try {
        const obj = JSON.parse(m[1].trim());
        if (obj && obj.type === 'videos') {
            // 把画布已有的分镜图批量转视频，无需 items
            action = { type: 'videos', badge: obj.badge || '视频', items: [] };
        } else if (obj && Array.isArray(obj.items) && obj.items.length) {
            action = {
                type: obj.type || 'images',
                badge: obj.badge || '创作',
                items: obj.items.filter(it => it && it.prompt).map(it => ({
                    label: String(it.label || '画面'),
                    prompt: String(it.prompt),
                    w: it.w || 320, h: it.h || 320
                }))
            };
            if (!action.items.length) action = null;
        }
    } catch (e) { /* JSON 解析失败，忽略动作 */ }
    const clean = text.replace(re, '').trim();
    return { clean: clean || '（我已经准备好啦，点下面按钮继续 👇）', action };
}

// 发送一条用户消息，走后台 VOD 生文模型进行对话式创作
async function cvChatSend(userText) {
    if (CV.busy || !userText) return;
    cvMeMsg(userText);                       // 记录并渲染用户消息
    CV.busy = true;
    const sendBtn = document.getElementById('cv-send');
    if (sendBtn) sendBtn.disabled = true;
    // typing 气泡
    const body = document.getElementById('cv-guide-body');
    const typing = document.createElement('div');
    typing.className = 'cv-msg bot cv-typing';
    typing.innerHTML = `<div class="bubble"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>`;
    body.appendChild(typing);
    cvScrollGuide();
    try {
        const messages = cvBuildChatMessages();
        const r = await $post('/aigc/text', { messages, max_tokens: 1500, temperature: 0.85 }, { timeout: 90000 });
        typing.remove();
        if (r.status === 'success' && r.text) {
            const { clean, action } = cvParseChatActions(r.text);
            const msgEl = cvBotMsg(clean);   // 记录并渲染（存的是清洗后的正文）
            if (action) cvAttachGenAction(msgEl, action);
        } else {
            cvBotMsg('（模型没有返回内容，换个说法再试试？）', false);
        }
    } catch (e) {
        typing.remove();
        cvBotMsg('（网络或模型繁忙：' + (e.message || '请求失败') + '）稍后再试一次。', false);
    } finally {
        CV.busy = false;
        if (sendBtn) sendBtn.disabled = false;
        document.getElementById('cv-input')?.focus();
    }
}

// 在 AI 回复气泡下方挂「一键生成」按钮（用户确认才真正生成）
function cvAttachGenAction(msgEl, action) {
    if (!msgEl) return;
    const wrap = document.createElement('div');
    wrap.className = 'cv-inline-act';

    if (action.type === 'videos') {
        // 把画布已有的分镜图批量转视频
        const imgCount = CV.nodes.filter(n => n.type === 'image' && n.url && !n.loading).length;
        const btn = document.createElement('button');
        btn.className = 'cv-opt';
        btn.textContent = imgCount ? `🎬 把这 ${imgCount} 张分镜图生成视频` : '🎬 生成分镜视频';
        btn.onclick = async () => {
            if (CV.busy) return;
            if (!imgCount) { toast('画布上还没有分镜图，先生成图片吧', 'err'); return; }
            wrap.remove();
            await cvBatchImageToVideo();   // 不传 = 用画布全部图片
        };
        wrap.appendChild(btn);
        msgEl.appendChild(wrap);
        cvScrollGuide();
        return;
    }

    // 默认：批量生成图片
    const n = action.items.length;
    const btn = document.createElement('button');
    btn.className = 'cv-opt';
    btn.textContent = `🎨 生成这 ${n} 张画面`;
    btn.onclick = async () => {
        if (CV.busy) return;
        wrap.remove();
        const heroUrl = CV.answers._heroUrl || (CVP.get(CV.pid) || {}).heroUrl || '';
        cvBotMsg(`好，开始生成 ${n} 张画面${heroUrl ? '（以主角图为参考保持一致）' : ''}，落到左侧画布…⚡`, false);
        CV.busy = true;
        const ok = await cvBatchGenerate(action.items, action.badge, action.badge, { refUrls: heroUrl ? [heroUrl] : null });
        CV.busy = false;
        cvBotMsg(`完成 🎉 成功 ${ok}/${n} 张。可以继续让我调整，或把图片「▶ 生成视频」、多段「🎬 剪短片」。`, false);
    };
    wrap.appendChild(btn);
    // 顺带给一个「换一版提示词」轻量入口
    const alt = document.createElement('button');
    alt.className = 'cv-opt';
    alt.textContent = '✍️ 再改改';
    alt.onclick = () => { const inp = document.getElementById('cv-input'); if (inp) { inp.focus(); inp.placeholder = '说说哪里想调整…'; } };
    wrap.appendChild(alt);
    msgEl.appendChild(wrap);
    cvScrollGuide();
}


// ---------- 剪辑篮（点选画布素材 → 统一剪辑） ----------
// 把单个节点加入剪辑篮
function cvTrayAdd(nid) {
    const n = CV.nodes.find(x => String(x.id) === String(nid));
    if (!n || !n.url || (n.type !== 'image' && n.type !== 'video')) { toast('该素材暂不可加入', 'err'); return; }
    if (!Array.isArray(CV.tray)) CV.tray = [];
    if (CV.tray.some(t => String(t.nid) === String(nid))) { toast('已在剪辑篮里', 'ok'); cvRenderTray(); return; }
    CV.tray.push({ nid: n.id, type: n.type, url: n.url, title: n.title || (n.type === 'video' ? '视频' : '图片') });
    cvRenderTray();
    toast(`已加入剪辑篮（${CV.tray.length}）`, 'ok');
}

// 批量加入（框选浮条调用）
function cvTrayAddMany(ids) {
    if (!Array.isArray(CV.tray)) CV.tray = [];
    let added = 0;
    (ids || []).forEach(id => {
        const n = CV.nodes.find(x => String(x.id) === String(id));
        if (!n || !n.url || (n.type !== 'image' && n.type !== 'video')) return;
        if (CV.tray.some(t => String(t.nid) === String(id))) return;
        CV.tray.push({ nid: n.id, type: n.type, url: n.url, title: n.title || (n.type === 'video' ? '视频' : '图片') });
        added++;
    });
    cvClearSelHighlight();
    cvRenderTray();
    toast(added ? `已加入剪辑篮 ${added} 个素材` : '这些素材都已在篮中', added ? 'ok' : 'err');
}

function cvTrayRemove(idx) {
    if (!Array.isArray(CV.tray)) return;
    CV.tray.splice(idx, 1);
    cvRenderTray();
}

function cvTrayClear() {
    CV.tray = [];
    cvRenderTray();
}

function cvTrayToggleFold() {
    document.getElementById('cv-tray')?.classList.toggle('folded');
}

// 渲染剪辑篮：缩略图 + 动态统一操作按钮
function cvRenderTray() {
    const box = document.getElementById('cv-tray');
    if (!box) return;
    const tray = Array.isArray(CV.tray) ? CV.tray : [];
    // 剔除已被删除的节点
    CV.tray = tray.filter(t => CV.nodes.some(n => String(n.id) === String(t.nid) && n.url));
    const list = CV.tray;
    // 篮子常驻可见：即使为空也展示引导，让用户知道这个功能存在
    box.style.display = 'flex';
    box.classList.toggle('empty', !list.length);
    const cnt = document.getElementById('cv-tray-count');
    if (cnt) cnt.textContent = list.length;
    const body = document.getElementById('cv-tray-body');
    if (body) {
        if (!list.length) {
            body.innerHTML = `<div class="cv-tray-empty">在画布上点选图片/视频，点素材上的「➕ 剪辑篮」或框选后「➕ 剪辑篮」把它们汇集到这里，统一拼接 / 成片 / 转视频。</div>`;
        } else {
            body.innerHTML = list.map((t, i) => `
            <div class="cv-tray-item" title="${escapeHtml(t.title)}" onclick="cvPreview('${t.url}')">
                <span class="idx">${i + 1}</span>
                <button class="rm" onclick="event.stopPropagation();cvTrayRemove(${i})" title="移出">×</button>
                ${t.type === 'video' ? `<video src="${t.url}" muted preload="metadata"></video>` : `<img src="${t.url}" loading="lazy">`}
                <span class="kind">${t.type === 'video' ? '🎬' : '🖼'}</span>
            </div>`).join('');
        }
    }
    // 动态操作按钮：按篮内素材类型决定可用的统一剪辑动作
    const acts = document.getElementById('cv-tray-acts');
    if (acts) {
        const imgs = list.filter(t => t.type === 'image');
        const vids = list.filter(t => t.type === 'video');
        let html = '';
        if (imgs.length >= 1) html += `<button onclick="cvTrayToVideos()" title="把篮中 ${imgs.length} 张图批量生成分镜视频">🎬 图片转视频 (${imgs.length})</button>`;
        if (vids.length >= 2) html += `<button onclick="cvTrayConcat()" title="把篮中 ${vids.length} 段视频拼接成完整短片">🔗 拼接短片 (${vids.length})</button>`;
        if (vids.length >= 1) html += `<button onclick="cvTrayFilm()" title="把篮中视频配音+字幕+过渡剪成成片">✨ 一键成片 (${vids.length})</button>`;
        if (!html) html = '';
        else html += `<span class="hint">按缩略图顺序处理；点缩略图预览，点 × 移出。</span>`;
        acts.innerHTML = html;
    }
}

// 剪辑篮统一操作：图片批量转视频
function cvTrayToVideos() {
    const ids = (CV.tray || []).filter(t => t.type === 'image').map(t => t.nid);
    if (!ids.length) { toast('剪辑篮里没有图片', 'err'); return; }
    cvBatchImageToVideo(ids);
}

// 剪辑篮统一操作：视频拼接（预置篮内视频顺序）
function cvTrayConcat() {
    const vids = (CV.tray || []).filter(t => t.type === 'video');
    if (vids.length < 2) { toast('至少需要 2 段视频', 'err'); return; }
    cvOpenConcat(null, vids.map(t => ({ id: t.nid, url: t.url, title: t.title })));
}

// 剪辑篮统一操作：一键成片（预置篮内视频顺序）
function cvTrayFilm() {
    const vids = (CV.tray || []).filter(t => t.type === 'video');
    if (vids.length < 1) { toast('剪辑篮里没有视频', 'err'); return; }
    cvOpenFilm(null, vids.map(t => ({ id: t.nid, url: t.url, title: t.title })));
}

// ---------- 项目素材库 ----------
function cvToggleAssets() {
    document.getElementById('cv-assets')?.classList.toggle('open');
}

function cvAddAsset(asset) {
    if (!CV.pid || !asset || !asset.url) return;
    const p = CVP.get(CV.pid);
    if (!p) return;
    const assets = p.assets || [];
    if (assets.some(a => a.url === asset.url)) return;  // 去重
    assets.unshift({
        id: 'a_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: asset.type || 'image', url: asset.url, title: asset.title || '素材',
        at: Date.now()
    });
    CVP.update(CV.pid, { assets });
    cvRenderAssets();
}

function cvRenderAssets() {
    const body = document.getElementById('cv-assets-body');
    const cnt = document.getElementById('cv-asset-count');
    if (!body) return;
    const p = CVP.get(CV.pid);
    const assets = (p && p.assets) || [];
    if (cnt) cnt.textContent = assets.length;
    if (!assets.length) {
        body.innerHTML = `<div class="cv-assets-empty">生成的图片/视频会自动收进这里<br>点素材可添加回画布</div>`;
        return;
    }
    body.innerHTML = assets.map(a => `
        <div class="cv-asset-item" title="${escapeHtml(a.title)}">
            ${a.type === 'video'
                ? `<video src="${a.url}" muted></video>`
                : `<img src="${a.url}" loading="lazy">`}
            <div class="cv-asset-ops">
                <button onclick="cvAssetToCanvas('${a.id}')" title="添加到画布">＋</button>
                ${a.type !== 'video' ? `<button onclick="cvAssetAiEdit('${a.id}')" title="以此图为参考做 AI 编辑/图生图">🎨</button>` : ''}
                <button onclick="cvAssetPreview('${a.id}')" title="预览">🔍</button>
                <button onclick="cvDelAsset('${a.id}')" title="删除素材">🗑</button>
            </div>
        </div>`).join('');
}

// 素材库图片：直接以其为参考图做 AI 编辑，结果落到画布 + 素材库
function cvAssetAiEdit(aid) {
    const p = CVP.get(CV.pid);
    const a = (p?.assets || []).find(x => x.id === aid);
    if (!a || !a.url) return;
    cvAiEditImage(null, a.url, a.title || '素材');
}

function cvAssetToCanvas(aid) {
    const p = CVP.get(CV.pid);
    const a = (p?.assets || []).find(x => x.id === aid);
    if (!a) return;
    const node = cvAddNode({
        type: a.type || 'image', title: a.title || '素材', badge: '素材',
        url: a.url, w: 300, h: 300,
        _prompt: '', _flowName: ''
    });
    cvRenderNode(node);
    cvPersist(true);
    cvFit();
}

function cvAssetPreview(aid) {
    const p = CVP.get(CV.pid);
    const a = (p?.assets || []).find(x => x.id === aid);
    if (a) cvPreview(a.url);
}

function cvDelAsset(aid) {
    const p = CVP.get(CV.pid);
    if (!p) return;
    CVP.update(CV.pid, { assets: (p.assets || []).filter(x => x.id !== aid) });
    cvRenderAssets();
}

// ==================== VS 模型真人素材库（活体认证 + 素材管理） ====================
// 本地缓存已创建的素材（asset://xxx），供视频生成弹窗选择
let _vsMaterials = JSON.parse(localStorage.getItem('vs_materials') || '[]');
let _vsLivenessToken = null;
let _vsGroupId = null;

function _vsSaveCache() {
    localStorage.setItem('vs_materials', JSON.stringify(_vsMaterials));
}

// 显示流程帮助
function vsShowHelp() {
    const m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
    m.innerHTML = `
        <div style="background:var(--bg-card);border-radius:12px;padding:24px;max-width:520px;max-height:80vh;overflow:auto">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h3 style="margin:0;font-size:16px">🪪 VS 模型真人素材接入流程</h3>
                <button class="cv-btn-ghost" onclick="this.closest('div[style*=fixed]').remove()">✕</button>
            </div>
            <div style="font-size:13px;line-height:1.7;color:var(--text-secondary)">
                <p><b>为什么需要这一步？</b><br>VS 模型（腾讯自研视频模型）默认会拦截含真人脸的输入图片，需通过活体认证把真人照片注册成素材（<code>asset://xxx</code>）后，再用素材生成视频。</p>
                <ol style="padding-left:18px;margin:10px 0">
                    <li><b>发起活体认证</b>：点击「发起活体认证」，在弹出的 H5 页面完成人脸识别（眨眼/张嘴）。</li>
                    <li><b>创建真人素材</b>：认证通过后拿到 <code>GroupId</code>，把真人照片 URL 提交创建素材，返回 <code>TaskId</code>。</li>
                    <li><b>查询素材 AssetId</b>：用 TaskId 查询，拿到 <code>asset://AssetId</code>。</li>
                    <li><b>生成视频</b>：在视频生成弹窗中（VS 模型）选择已验证素材，自动用 <code>asset://</code> 调用 /aigc/video。</li>
                </ol>
                <p style="color:var(--text-muted);font-size:12px">注：非真人（虚拟人）素材可跳过活体认证，直接走第 3 步。</p>
            </div>
        </div>`;
    document.body.appendChild(m);
}

// 刷新素材列表（页面加载后调用）
async function vsRefreshMaterialList() {
    const container = document.getElementById('vs-material-list');
    if (!container) return;
    if (!_vsMaterials.length) {
        container.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:20px;text-align:center;width:100%">暂无真人素材 · 点击右上角「发起活体认证」开始</div>';
        return;
    }
    container.innerHTML = _vsMaterials.map(m => `
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:10px;width:180px;display:flex;flex-direction:column;gap:6px">
            <div style="font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(m.name || '素材')}</div>
            <div style="font-size:10px;color:var(--text-muted);font-family:monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${m.assetUrl}">${escapeHtml(m.assetUrl)}</div>
            <div style="font-size:10px;color:${m.isReal?'#22c55e':'var(--text-muted)'}">${m.isReal?'🟢 真人':'⚪ 虚拟人'} · ${m.assetType || 'Image'}</div>
            <div style="display:flex;gap:6px;margin-top:4px">
                <button class="btn btn-sm btn-outline" style="font-size:10px;flex:1" onclick="vsCopyAsset('${m.assetUrl}')">复制</button>
                <button class="btn btn-sm btn-outline" style="font-size:10px;color:#ef4444;border-color:#ef4444" onclick="vsDeleteMaterial('${m.assetId}','${m.groupId}')">删除</button>
            </div>
        </div>
    `).join('');
}

function vsCopyAsset(url) {
    navigator.clipboard.writeText(url).then(() => toast('已复制：' + url, 'ok'))
        .catch(() => toast('复制失败', 'err'));
}

// 第 1 步：发起活体认证
async function vsStartLiveness() {
    toast('正在发起活体认证...', 'info');
    try {
        const r = await $post('/aigc/liveness-validate', {}, { timeout: 30000 });
        if (r.status !== 'ok') throw new Error(r.message || '发起失败');
        _vsLivenessToken = r.LivenessToken;
        // 弹窗承载 H5Link
        const m = document.createElement('div');
        m.id = 'vs-liveness-modal';
        m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
        m.innerHTML = `
            <div style="background:var(--bg-card);border-radius:12px;padding:20px;width:100%;max-width:480px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                    <h3 style="margin:0;font-size:15px">🪪 活体认证</h3>
                    <button class="cv-btn-ghost" onclick="this.closest('div[style*=fixed]').remove()">✕</button>
                </div>
                <p style="font-size:12px;color:var(--text-muted);margin-bottom:10px">用手机扫码或点击下方链接在新页面完成认证（眨眼/张嘴），完成后点「我已完成」。</p>
                <div style="background:var(--bg);padding:10px;border-radius:6px;font-size:11px;word-break:break-all;margin-bottom:10px;border:1px solid var(--border)">
                    <a href="${r.H5Link}" target="_blank" style="color:var(--accent)">${escapeHtml(r.H5Link)}</a>
                </div>
                <div style="display:flex;gap:8px">
                    <a href="${r.H5Link}" target="_blank" class="btn btn-primary" style="flex:1;text-align:center">🔗 打开认证页面</a>
                    <button class="btn btn-outline" onclick="vsCheckLivenessResult()">✓ 我已完成</button>
                </div>
                <div id="vs-liveness-status" style="margin-top:10px;font-size:12px;color:var(--text-muted)"></div>
            </div>`;
        document.body.appendChild(m);
    } catch (e) {
        toast('活体认证发起失败：' + (e.message || ''), 'err');
    }
}

// 第 2 步：查询活体认证结果
async function vsCheckLivenessResult() {
    if (!_vsLivenessToken) { toast('LivenessToken 已失效，请重新发起', 'err'); return; }
    const st = document.getElementById('vs-liveness-status');
    if (st) st.textContent = '查询中...';
    try {
        const r = await $get('/aigc/liveness-validate/result?liveness_token=' + encodeURIComponent(_vsLivenessToken), { timeout: 15000 });
        if (r.status !== 'ok') throw new Error(r.message || '查询失败');
        if (r.GroupId) {
            _vsGroupId = r.GroupId;
            if (st) st.innerHTML = `✅ 认证通过！GroupId: <code>${r.GroupId}</code>`;
            toast('活体认证通过，可以创建真人素材了', 'ok');
            // 自动关闭弹窗，打开创建素材对话框
            document.getElementById('vs-liveness-modal')?.remove();
            vsCreateMaterialDialog(true, _vsGroupId);
        } else if (r.Status === 'Pending' || r.Status === 'Processing') {
            if (st) st.textContent = '认证中，请稍候再点「我已完成」...';
            toast('认证尚未完成，请稍候', 'info');
        } else {
            if (st) st.textContent = '认证失败或未通过：' + (r.Status || '未知');
            toast('活体认证未通过', 'err');
        }
    } catch (e) {
        if (st) st.textContent = '查询失败：' + (e.message || '');
        toast('查询失败：' + (e.message || ''), 'err');
    }
}

// 第 3 步：创建素材对话框
function vsCreateMaterialDialog(isReal, groupId) {
    const isRealPerson = isReal !== false;
    const gid = groupId || _vsGroupId || '';
    if (isRealPerson && !gid) {
        toast('请先完成活体认证拿 GroupId', 'err');
        vsStartLiveness();
        return;
    }
    const m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
    m.innerHTML = `
        <div style="background:var(--bg-card);border-radius:12px;padding:20px;width:100%;max-width:460px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <h3 style="margin:0;font-size:15px">＋ 创建${isRealPerson ? '真人' : '非真人（虚拟人）'}素材</h3>
                <button class="cv-btn-ghost" onclick="this.closest('div[style*=fixed]').remove()">✕</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;font-size:13px">
                <div>
                    <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px">GroupId ${isRealPerson ? '(活体认证返回，不可改)' : '(可随意指定)'}</label>
                    <input id="vs-mat-groupid" value="${escapeHtml(gid)}" ${isRealPerson ? 'readonly' : ''}
                        style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;box-sizing:border-box;font-size:12px">
                </div>
                <div>
                    <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px">素材类型</label>
                    <select id="vs-mat-type" onchange="onVsMatTypeChange(this)"
                        style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;box-sizing:border-box;font-size:12px">
                        <option value="Image" selected>Image（图片）</option>
                        <option value="Video">Video（视频）</option>
                        <option value="Audio">Audio（音频）</option>
                    </select>
                </div>
                <div>
                    <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px">素材文件（图片 / 视频 / 音频）</label>
                    <input type="file" id="vs-mat-file" accept="image/*" onchange="onVsMatFileChange(this)"
                        style="width:100%;padding:6px;border:1px solid var(--border);border-radius:6px;box-sizing:border-box;font-size:12px">
                    <div id="vs-mat-preview" style="margin-top:6px;font-size:11px;color:var(--text-muted);display:flex;align-items:center;gap:8px"></div>
                    <input type="hidden" id="vs-mat-url" value="">
                    <div id="vs-mat-upload-status" style="font-size:11px;color:var(--text-muted);margin-top:4px"></div>
                </div>
                <div>
                    <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px">名称（可选）</label>
                    <input id="vs-mat-name" placeholder="例：本人正面照"
                        style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;box-sizing:border-box;font-size:12px">
                </div>
                <div style="background:rgba(255,177,53,0.08);border:1px solid #ffb53d33;padding:8px;border-radius:6px;font-size:11px;color:var(--text-secondary)">
                    ⚠️ 提交即声明：本素材已获得本人（或合法授权方）授权用于 AI 视频生成。
                </div>
                <div style="display:flex;gap:8px;margin-top:6px">
                    <button class="btn btn-ghost" style="flex:1" onclick="this.closest('div[style*=fixed]').remove()">取消</button>
                    <button class="btn btn-primary" style="flex:2" onclick="vsSubmitMaterial(${isRealPerson})">提交并查询</button>
                </div>
                <div id="vs-mat-status" style="font-size:11px;color:var(--text-muted)"></div>
            </div>
        </div>`;
    document.body.appendChild(m);
}

// 素材类型切换时同步 file input 的 accept 并清空已选
function onVsMatTypeChange(sel) {
    const fi = document.getElementById('vs-mat-file');
    if (!fi) return;
    if (sel.value === 'Image') fi.accept = 'image/*';
    else if (sel.value === 'Video') fi.accept = 'video/*';
    else if (sel.value === 'Audio') fi.accept = 'audio/*';
    fi.value = '';
    const pv = document.getElementById('vs-mat-preview'); if (pv) pv.innerHTML = '';
    const hi = document.getElementById('vs-mat-url'); if (hi) hi.value = '';
    const st = document.getElementById('vs-mat-upload-status'); if (st) st.textContent = '';
}

// 选中文件后立即上传到服务器，拿到公网 URL 写回隐藏字段
async function onVsMatFileChange(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const typeSel = document.getElementById('vs-mat-type');
    const ftype = typeSel ? typeSel.value : 'Image';
    // MIME 校验：与选择的素材类型保持一致
    if (ftype === 'Image' && !f.type.startsWith('image/')) {
        toast('素材类型是图片，请上传图片文件', 'err'); input.value = ''; return;
    }
    if (ftype === 'Video' && !f.type.startsWith('video/')) {
        toast('素材类型是视频，请上传视频文件', 'err'); input.value = ''; return;
    }
    if (ftype === 'Audio' && !f.type.startsWith('audio/')) {
        toast('素材类型是音频，请上传音频文件', 'err'); input.value = ''; return;
    }
    const status = document.getElementById('vs-mat-upload-status');
    const preview = document.getElementById('vs-mat-preview');
    const urlInput = document.getElementById('vs-mat-url');
    if (status) status.textContent = '上传中…';
    const url = await _uploadRefImage(f);
    if (!url) {
        if (status) status.textContent = '上传失败，请重试';
        input.value = '';
        return;
    }
    urlInput.value = url;
    if (status) status.textContent = '已上传 ✓  ' + (f.size / 1024 / 1024).toFixed(2) + ' MB';
    if (preview) {
        const nameHtml = `<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(f.name)}</span>`;
        let thumb = '';
        if (f.type.startsWith('image/')) {
            thumb = `<img src="${url}" style="width:48px;height:48px;object-fit:cover;border-radius:4px">`;
        } else {
            const icon = f.type.startsWith('video/') ? '🎬' : (f.type.startsWith('audio/') ? '🎵' : '📎');
            thumb = `<span style="width:48px;height:48px;display:inline-flex;align-items:center;justify-content:center;background:var(--bg-input);border-radius:4px;font-size:22px">${icon}</span>`;
        }
        preview.innerHTML = thumb + nameHtml;
    }
}

// 提交创建素材 + 轮询查询 AssetId
async function vsSubmitMaterial(isRealPerson) {
    const groupId = document.getElementById('vs-mat-groupid').value.trim();
    const assetType = document.getElementById('vs-mat-type').value;
    const fileInput = document.getElementById('vs-mat-file');
    let url = document.getElementById('vs-mat-url').value.trim();
    const name = document.getElementById('vs-mat-name').value.trim();
    const st = document.getElementById('vs-mat-status');

    if (!groupId) { toast('GroupId 必填', 'err'); return; }

    // 兜底：用户没触发 onchange（直接点提交）时现场上传一次
    if (!url) {
        const f = fileInput && fileInput.files && fileInput.files[0];
        if (!f) { toast('请选择素材文件', 'err'); return; }
        if (st) st.textContent = '上传中…';
        const uploaded = await _uploadRefImage(f);
        if (!uploaded) {
            if (st) st.textContent = '';
            toast('文件上传失败，请重试', 'err'); return;
        }
        url = uploaded;
        document.getElementById('vs-mat-url').value = url;
    }
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        toast('上传结果不是公网 URL，请重试', 'err'); return;
    }

    if (st) st.textContent = '提交中...';
    try {
        const r = await $post('/aigc/material/create', {
            group_id: groupId, asset_type: assetType, url,
            is_real_person: isRealPerson, name,
        }, { timeout: 30000 });
        if (r.status !== 'ok') throw new Error(r.message || '提交失败');
        const taskId = r.TaskId;
        if (st) st.textContent = '已提交，正在查询 AssetId...';
        // 轮询查询 AssetId（最多 60s）
        let assetId = null, status = '';
        for (let i = 0; i < 30; i++) {
            await new Promise(r => setTimeout(r, 2000));
            const q = await $get('/aigc/material/task?task_id=' + encodeURIComponent(taskId), { timeout: 15000 });
            if (q.status !== 'ok') { if (st) st.textContent = '查询失败：' + (q.message || ''); continue; }
            status = q.TaskStatus || '';
            if (q.AssetId) { assetId = q.AssetId; break; }
            if (status === 'FAIL') { if (st) st.textContent = '创建失败'; toast('素材创建失败', 'err'); return; }
            if (st) st.textContent = `状态: ${status}（${i * 2}s）...`;
        }
        if (!assetId) { if (st) st.textContent = '查询超时，可稍后用 TaskId 查询'; toast('查询超时', 'err'); return; }

        // 加入本地缓存
        _vsMaterials.push({
            assetId, assetUrl: 'asset://' + assetId,
            groupId, assetType, isReal: isRealPerson,
            name: name || '素材', taskId, createdAt: Date.now(),
        });
        _vsSaveCache();
        vsRefreshMaterialList();
        toast('✅ 素材创建成功！可在视频生成时选择使用', 'ok');
        // 关闭弹窗
        document.querySelector('div[style*="fixed"][id=""]')?.remove();
        // 兜底：关闭所有打开的创建素材弹窗
        document.querySelectorAll('div[style*="fixed"]').forEach(el => {
            if (el.querySelector('#vs-mat-groupid')) el.remove();
        });
    } catch (e) {
        if (st) st.textContent = '失败：' + (e.message || '');
        toast('创建素材失败：' + (e.message || ''), 'err');
    }
}

// 删除素材
async function vsDeleteMaterial(assetId, groupId) {
    if (!confirm('确认删除该素材？此操作不可撤销。')) return;
    try {
        const r = await $post('/aigc/material/delete', { asset_id: assetId, group_id: groupId }, { timeout: 15000 });
        if (r.status !== 'ok') throw new Error(r.message || '删除失败');
        // 从本地缓存移除
        _vsMaterials = _vsMaterials.filter(m => m.assetId !== assetId);
        _vsSaveCache();
        vsRefreshMaterialList();
        toast('已删除', 'ok');
    } catch (e) {
        // 即使后端失败，也从本地缓存移除（避免一直显示已删除的）
        _vsMaterials = _vsMaterials.filter(m => m.assetId !== assetId);
        _vsSaveCache();
        vsRefreshMaterialList();
        toast('删除失败（已从列表移除）：' + (e.message || ''), 'err');
    }
}

// 暴露给视频生成弹窗使用：获取可用的真人素材列表
function vsGetMaterials() { return _vsMaterials.slice(); }
</script>
