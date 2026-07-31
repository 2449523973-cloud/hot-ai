// HOT AI - Pages: Dashboard, Contents, Create, Calendar, Accounts, Tasks, Media, Templates, Admin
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

