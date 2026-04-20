// ===== VStv - Main Application =====

(function () {
    'use strict';

    const API_BASE = 'http://localhost:3000/api';
    const GOOGLE_CLIENT_ID = ''; // Set your Google Cloud OAuth Client ID here
    let CATEGORIES = [];
    let CHANNELS = [];
    let ALL_VIDEOS = [];

    async function fetchData(endpoint) {
        try {
            const resp = await fetch(`${API_BASE}${endpoint}`);
            return await resp.json();
        } catch (e) {
            console.error('Fetch error:', e);
            return null;
        }
    }

    async function postData(endpoint, data) {
        try {
            const resp = await fetch(`${API_BASE}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            return await resp.json();
        } catch (e) {
            console.error('Post error:', e);
            return null;
        }
    }

    function generateThumbColor(seed) {
        const hues = [142, 160, 180, 200, 220, 260, 280, 320, 340, 120, 100, 80];
        const h = hues[seed % hues.length];
        const s = 30 + (seed * 7) % 40;
        const l = 18 + (seed * 3) % 15;
        return `hsl(${h}, ${s}%, ${l}%)`;
    }

    function formatViews(n) {
        if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
        if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
        return n.toString();
    }

    function timeAgo(days) {
        if (days === 0) return 'Today';
        if (days === 1) return 'Yesterday';
        if (days < 7) return days + ' days ago';
        if (days < 30) return Math.floor(days / 7) + ' weeks ago';
        if (days < 365) return Math.floor(days / 30) + ' months ago';
        return Math.floor(days / 365) + ' years ago';
    }

    // State
    const state = {
        currentPage: 'home',
        favorites: [],
        likes: {},
        dislikes: {},
        commentLikes: {},
        commentDislikes: {},
        allVideos: [],
        searchQuery: '',
        currentVideoPage: 1,
        videosPerPage: 24,
        previousHash: '#/',
        userComments: {},
        currentUser: JSON.parse(localStorage.getItem('vstv_user') || 'null'),
        subscriptions: [],
        friends: [],
        watchLater: [],
        aiHistory: [],
    };

    async function syncInteractions() {
        if (!state.currentUser) return;
        const data = await fetchData(`/interactions/${state.currentUser.id}`);
        if (data) {
            state.likes = {}; data.likes.forEach(id => state.likes[id] = 1);
            state.dislikes = {}; data.dislikes.forEach(id => state.dislikes[id] = -1);
            state.favorites = data.favorites || [];
            state.watchLater = data.watch_later || [];
            state.subscriptions = data.subscriptions || [];
            state.friends = data.friends || [];
        }
    }

    // Track navigation history for back button
    let lastNonVideoHash = '#/';

    function renderHeaderAuth() {
        const authContainer = document.querySelector('.header-right');
        if (!authContainer) return;

        if (state.currentUser) {
            authContainer.innerHTML = `
                <a href="#" class="header-icon-btn" id="btn-theme-toggle" title="Toggle theme"><i class="fas fa-moon"></i></a>
                <a href="#" class="header-icon-btn" id="btn-messages" title="Messages"><i class="fas fa-envelope"></i></a>
                <a href="#" class="header-icon-btn" id="btn-notifications" title="Notifications"><i class="fas fa-bell"></i></a>
                <div class="user-profile-menu" style="position:relative; cursor:pointer;" onclick="this.querySelector('.dropdown-menu').classList.toggle('active')">
                    <div class="user-avatar" style="width:36px;height:36px;border-radius:50%;background:var(--primary);color:var(--bg-darkest);display:flex;align-items:center;justify-content:center;font-weight:700;margin-left:8px;">
                        ${state.currentUser.name.charAt(0)}
                    </div>
                    <div class="dropdown-menu" style="position:absolute;top:100%;right:0;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:8px 0;margin-top:8px;min-width:160px;box-shadow:var(--shadow-lg);display:none;z-index:100;">
                        <div style="padding:8px 16px;border-bottom:1px solid var(--border-color);margin-bottom:8px;">
                            <div style="font-weight:600;font-size:14px;">${state.currentUser.name}</div>
                            <div style="font-size:12px;color:var(--text-muted);">${state.currentUser.email}</div>
                        </div>
                        <a href="#/channel/${encodeURIComponent(state.currentUser.name)}" class="dropdown-item" style="display:block;padding:8px 16px;color:var(--text-secondary);font-size:13px;text-decoration:none;"><i class="fas fa-user fa-fw"></i> My Channel</a>
                        <a href="#/messages" class="dropdown-item" style="display:block;padding:8px 16px;color:var(--text-secondary);font-size:13px;text-decoration:none;"><i class="fas fa-envelope fa-fw"></i> Messages</a>
                        <a href="#" class="dropdown-item" id="btn-verify-trigger" style="display:block;padding:8px 16px;color:var(--text-secondary);font-size:13px;text-decoration:none;"><i class="fas fa-check-circle fa-fw"></i> Get Verified</a>
                        <a href="#/settings" class="dropdown-item" style="display:block;padding:8px 16px;color:var(--text-secondary);font-size:13px;text-decoration:none;"><i class="fas fa-cog fa-fw"></i> Settings</a>
                        <a href="#" class="dropdown-item" style="display:block;padding:8px 16px;color:var(--text-secondary);font-size:13px;text-decoration:none;" onclick="window.VStv.logout()"><i class="fas fa-sign-out-alt fa-fw"></i> Sign Out</a>
                    </div>
                </div>
            `;
            // Re-bind events for injected buttons
            document.getElementById('btn-verify-trigger').addEventListener('click', e => { e.preventDefault(); openModal('modal-verify'); });
            document.getElementById('btn-notifications').addEventListener('click', e => { e.preventDefault(); window.location.hash = '#/notifications'; });
            document.getElementById('btn-messages').addEventListener('click', e => { e.preventDefault(); window.location.hash = '#/messages'; });
            document.getElementById('btn-theme-toggle').addEventListener('click', handleThemeToggle);
        } else {
            authContainer.innerHTML = `
                <a href="#" class="header-icon-btn" id="btn-theme-toggle" title="Toggle theme"><i class="fas fa-moon"></i></a>
                <a href="#" class="header-icon-btn" id="btn-messages" title="Messages"><i class="fas fa-envelope"></i></a>
                <a href="#" class="header-icon-btn" id="btn-notifications" title="Notifications"><i class="fas fa-bell"></i></a>
                <a href="#" class="btn-primary" id="btn-login-header"><i class="fas fa-user"></i> Login</a>
            `;
            // Re-bind events
            document.getElementById('btn-login-header').addEventListener('click', e => { e.preventDefault(); openModal('modal-login'); });
            document.getElementById('btn-notifications').addEventListener('click', e => { e.preventDefault(); window.location.hash = '#/notifications'; });
            document.getElementById('btn-messages').addEventListener('click', e => { e.preventDefault(); window.location.hash = '#/messages'; });
            document.getElementById('btn-theme-toggle').addEventListener('click', handleThemeToggle);
        }
    }

    function handleThemeToggle(e) {
        if (e) e.preventDefault();
        document.body.classList.toggle('light-theme');
        const isLight = document.body.classList.contains('light-theme');

        const themeIcon = document.querySelector('#btn-theme-toggle i');
        if (themeIcon) {
            if (isLight) {
                themeIcon.classList.replace('fa-moon', 'fa-sun');
            } else {
                themeIcon.classList.replace('fa-sun', 'fa-moon');
            }
        }

        localStorage.setItem('vstv_theme', isLight ? 'light' : 'dark');
        showToast(isLight ? 'Light theme activated' : 'Dark theme activated');
    }

    // ===== RENDERING =====
    const mainContent = document.getElementById('main-content');

    function getVideoLikes(id) {
        return (state.likes[id] || 0) + Math.floor(id * 7 % 50) + 10;
    }
    function getVideoDislikes(id) {
        return (state.dislikes[id] || 0) + Math.floor(id * 3 % 10);
    }

    function renderVideoCard(video) {
        const isFav = state.favorites.includes(video.id);
        const isLiked = state.likes[video.id] > 0;
        const isDisliked = state.dislikes[video.id] < 0;
        const likeCount = getVideoLikes(video.id);
        const dislikeCount = getVideoDislikes(video.id);
        return `
            <div class="video-card" data-video-id="${video.id}" onclick="window.VStv.goToVideo(${video.id})">
                <div class="video-thumb" style="background:${video.thumb}">
                    <div class="video-thumb-img" style="background:${video.thumb};display:flex;align-items:center;justify-content:center;">
                        <i class="fas fa-play" style="font-size:28px;color:rgba(255,255,255,0.15)"></i>
                    </div>
                    <div class="video-thumb-overlay"></div>
                    <div class="video-play-btn"><i class="fas fa-play"></i></div>
                    <span class="video-duration">${video.duration}</span>
                    <span class="video-quality">${video.quality}</span>
                    <div class="video-actions-overlay">
                        <button class="video-action-btn" onclick="event.stopPropagation();window.VStv.toggleFavorite(${video.id})" title="${isFav ? 'Remove from favorites' : 'Add to favorites'}">
                            <i class="fas fa-heart" style="${isFav ? 'color:var(--primary)' : ''}"></i>
                        </button>
                        <button class="video-action-btn ${state.watchLater.includes(video.id) ? 'active' : ''}" onclick="event.stopPropagation();window.VStv.toggleWatchLater(${video.id})" title="Watch later">
                            <i class="fas fa-clock" style="${state.watchLater.includes(video.id) ? 'color:var(--primary)' : ''}"></i>
                        </button>
                    </div>
                </div>
                <div class="video-info">
                    <div class="video-title">${video.title}</div>
                    <div class="video-channel" onclick="event.stopPropagation();window.VStv.goToProfile('${video.channel}')">${video.channel} <i class="fas fa-check-circle verified-badge"></i></div>
                    <div class="video-meta">
                        <span><i class="fas fa-eye"></i> ${formatViews(video.views)}</span>
                        <span><i class="fas fa-clock"></i> ${timeAgo(video.daysAgo)}</span>
                    </div>
                    <div class="video-card-reactions">
                        <button class="reaction-btn ${isLiked ? 'active' : ''}" onclick="event.stopPropagation();window.VStv.likeVideo(${video.id})" title="Like">
                            <i class="fas fa-thumbs-up"></i> <span>${likeCount}</span>
                        </button>
                        <button class="reaction-btn dislike ${isDisliked ? 'active' : ''}" onclick="event.stopPropagation();window.VStv.dislikeVideo(${video.id})" title="Dislike">
                            <i class="fas fa-thumbs-down"></i> <span>${dislikeCount}</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderPagination(totalItems, currentPage, perPage) {
        const totalPages = Math.ceil(totalItems / perPage);
        if (totalPages <= 1) return '';

        let html = '<div class="pagination">';
        html += `<button class="page-btn ${currentPage === 1 ? 'disabled' : ''}" onclick="window.VStv.changePage(${currentPage - 1})"><i class="fas fa-chevron-left"></i></button>`;

        const startPage = Math.max(1, currentPage - 2);
        const endPage = Math.min(totalPages, startPage + 4);

        if (startPage > 1) {
            html += `<button class="page-btn" onclick="window.VStv.changePage(1)">1</button>`;
            if (startPage > 2) html += `<span class="page-btn disabled">…</span>`;
        }

        for (let i = startPage; i <= endPage; i++) {
            html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="window.VStv.changePage(${i})">${i}</button>`;
        }

        if (endPage < totalPages) {
            if (endPage < totalPages - 1) html += `<span class="page-btn disabled">…</span>`;
            html += `<button class="page-btn" onclick="window.VStv.changePage(${totalPages})">${totalPages}</button>`;
        }

        html += `<button class="page-btn ${currentPage === totalPages ? 'disabled' : ''}" onclick="window.VStv.changePage(${currentPage + 1})"><i class="fas fa-chevron-right"></i></button>`;
        html += '</div>';
        return html;
    }

    // ===== PAGE RENDERERS =====

    function renderHomePage(sortType = 'trending') {
        let videos = [...state.allVideos];

        switch (sortType) {
            case 'newest': videos.sort((a, b) => a.daysAgo - b.daysAgo); break;
            case 'popular': videos.sort((a, b) => b.views - a.views); break;
            case 'top-rated': videos.sort((a, b) => b.rating - a.rating); break;
            default: // trending - mix of views and recency
                videos.sort((a, b) => (b.views / (b.daysAgo + 1)) - (a.views / (a.daysAgo + 1)));
        }

        const start = (state.currentVideoPage - 1) * state.videosPerPage;
        const paged = videos.slice(start, start + state.videosPerPage);

        const titles = {
            'home': '<i class="fas fa-fire"></i> Trending Videos',
            'trending': '<i class="fas fa-fire"></i> Trending Videos',
            'newest': '<i class="fas fa-clock"></i> Newest Videos',
            'popular': '<i class="fas fa-star"></i> Most Popular',
        };

        mainContent.innerHTML = `
            <div class="page-header">
                <h1>${titles[state.currentPage] || titles['home']}</h1>
            </div>
            <div class="video-grid">
                ${paged.map(v => renderVideoCard(v)).join('')}
            </div>
            ${renderPagination(videos.length, state.currentVideoPage, state.videosPerPage)}
        `;
    }

    async function renderVideoPage(id) {
        const video = await fetchData(`/videos/${id}`);
        if (!video) {
            mainContent.innerHTML = '<div class="empty-state"><h3>Video not found</h3></div>';
            return;
        }
        const comments = await fetchData(`/comments/${id}`) || [];
        const related = state.allVideos.filter(v => v.id !== id).slice(0, 10);

        mainContent.innerHTML = `
            <div class="video-detail-container">
                <div class="video-main-section">
                    <div class="video-player-wrapper">
                        ${video.video_file ? `
                        <video id="html5-video-${video.id}" class="video-player-element" controls autoplay preload="metadata" poster="" style="width:100%;aspect-ratio:16/9;background:#000;border-radius:var(--radius-lg);">
                            <source src="${video.video_file}" type="video/mp4">
                            Your browser does not support the video tag.
                        </video>` : `
                        <div class="video-thumbnail-large" id="video-placeholder-${video.id}" style="background:${video.thumb}">
                            <div class="play-overlay" onclick="window.VStv.playVideo(${video.id})">
                                <div class="play-overlay-btn"><i class="fas fa-play"></i></div>
                            </div>
                        </div>
                    
                    <div class="active-video-container" id="active-video-container-${video.id}" style="display:none" 
                        onclick="window.VStv.handleVideoClick(event, ${video.id})"
                        ondblclick="window.VStv.handleVideoDoubleClick(event, ${video.id})">
                        <div class="video-actual-player">
                            <div class="video-center-play-btn" id="video-center-btn-${video.id}" onclick="event.stopPropagation();window.VStv.togglePlayPause(${video.id})">
                                <i class="fas fa-pause"></i>
                            </div>
                        </div>
                        <div class="video-controls-bottom" id="video-controls-${video.id}" onclick="event.stopPropagation()">
                            <div class="progress-bar-container" onclick="window.VStv.seekVideo(event, ${video.id})">
                                <div class="progress-bar" id="progress-bar-${video.id}"></div>
                            </div>
                            <div class="controls-row">
                                <div class="left-controls">
                                    <button class="ctrl-btn play-btn" onclick="window.VStv.togglePlayPause(${video.id})"><i class="fas fa-pause"></i></button>
                                    <div class="volume-container">
                                        <button class="ctrl-btn volume-btn"><i class="fas fa-volume-up"></i></button>
                                        <input type="range" class="volume-slider" min="0" max="100" value="80" oninput="window.VStv.changeVolume(this.value, ${video.id})">
                                        <span class="volume-percent" id="volume-percent-${video.id}">80%</span>
                                    </div>
                                    <span class="time-display" id="time-display-${video.id}">0:00 / ${video.duration}</span>
                                </div>
                                <div class="right-controls">
                                    <div class="settings-container">
                                        <button class="ctrl-btn" onclick="window.VStv.toggleSettingsMenu(${video.id})"><i class="fas fa-cog"></i></button>
                                        <div class="settings-dropup" id="settings-dropup-${video.id}">
                                            <div class="dropup-item" onclick="window.VStv.setPlaybackSpeed(0.5, ${video.id})">0.5x</div>
                                            <div class="dropup-item" onclick="window.VStv.setPlaybackSpeed(1, ${video.id})">Normal</div>
                                            <div class="dropup-item" onclick="window.VStv.setPlaybackSpeed(1.5, ${video.id})">1.5x</div>
                                            <div class="dropup-item" onclick="window.VStv.setPlaybackSpeed(2, ${video.id})">2x</div>
                                            <hr>
                                            <div class="dropup-item">Quality: 1080p</div>
                                        </div>
                                    </div>
                                    <button class="ctrl-btn" onclick="window.VStv.toggleFullscreen('active-video-container-${video.id}')"><i class="fas fa-expand"></i></button>
                                </div>
                            </div>
                        </div>
                        <div class="skip-indicator skip-left" id="skip-left-${video.id}"><i class="fas fa-backward"></i><span>10s</span></div>
                        <div class="skip-indicator skip-right" id="skip-right-${video.id}"><i class="fas fa-forward"></i><span>10s</span></div>
                    </div>`}

                    <div class="video-title-row">
                        <h1>${video.title}</h1>
                        <div class="video-actions">
                            <button class="action-btn ${state.likes[video.id] ? 'active' : ''}" onclick="window.VStv.likeVideo(${video.id}, true)">
                                <i class="fas fa-thumbs-up" style="${state.likes[video.id] ? 'color:var(--primary)' : ''}"></i> <span>Like</span>
                            </button>
                            <button class="action-btn ${state.dislikes[video.id] ? 'active' : ''}" onclick="window.VStv.dislikeVideo(${video.id}, true)">
                                <i class="fas fa-thumbs-down" style="${state.dislikes[video.id] ? 'color:red' : ''}"></i> <span>Dislike</span>
                            </button>
                            <button class="action-btn" onclick="window.VStv.showToast('Shared!')"><i class="fas fa-share"></i> Share</button>
                            <button class="action-btn ${state.favorites.includes(video.id) ? 'active' : ''}" onclick="window.VStv.toggleFavorite(${video.id})">
                                <i class="fas fa-heart" style="${state.favorites.includes(video.id) ? 'color:#e74c3c' : ''}"></i> Save
                            </button>
                            <button class="action-btn ${state.watchLater.includes(video.id) ? 'active' : ''}" onclick="window.VStv.toggleWatchLater(${video.id})">
                                <i class="fas fa-clock" style="${state.watchLater.includes(video.id) ? 'color:var(--primary)' : ''}"></i> Later
                            </button>
                        </div>
                    </div>

                    <div class="video-meta-row">
                        <div class="video-views">${formatViews(video.views)} views • ${timeAgo(video.daysAgo)}</div>
                        <div class="video-quality-label">${video.quality}</div>
                    </div>

                    <div class="channel-info-card">
                        <div class="channel-main" onclick="window.VStv.goToProfile('${video.channel}')">
                            <div class="channel-avatar">${video.channel.charAt(0)}</div>
                            <div class="channel-details">
                                <div class="channel-name">${video.channel} <i class="fas fa-check-circle" style="color:var(--primary)"></i></div>
                                <div class="channel-subs">1.2M subscribers</div>
                            </div>
                        </div>
                        <button class="btn-subscribe" onclick="event.stopPropagation(); window.VStv.toggleSubscribe('${video.channel}')">Subscribe</button>
                    </div>

                    <div class="comments-section">
                        <div class="comments-header">
                            <i class="fas fa-comments"></i> Comments <span>(${comments.length})</span>
                        </div>
                        <div class="comment-input-wrapper">
                            <div class="comment-avatar"><i class="fas fa-user"></i></div>
                            <textarea class="comment-input" id="main-comment-input" placeholder="Add a comment..." rows="1"></textarea>
                            <button class="comment-send-btn" onclick="window.VStv.postComment(${video.id})" title="Send"><i class="fas fa-paper-plane"></i></button>
                        </div>
                        <div id="comments-list">
                        ${comments.map((c, ci) => {
                            const isAuthor = state.currentUser && state.currentUser.name === c.author;
                            const commentKey = c.id || `local-${ci}`;
                            const isLiked = state.commentLikes[commentKey];
                            const isDisliked = state.commentDislikes[commentKey];
                            return `
                            <div class="comment-item" id="comment-${c.id}">
                                <div class="comment-avatar">${(c.author || '?').charAt(0)}</div>
                                <div class="comment-body">
                                    <div class="comment-author">${c.author} <span>${c.time}</span></div>
                                    <div class="comment-text">${c.text}</div>
                                    <div class="comment-actions">
                                        <button class="comment-action-btn like ${isLiked ? 'active' : ''}" onclick="window.VStv.toggleCommentLike('${commentKey}', this)">
                                            <i class="fas fa-thumbs-up"></i> <span>${c.likes || 0}</span>
                                        </button>
                                        <button class="comment-action-btn dislike ${isDisliked ? 'active' : ''}" onclick="window.VStv.toggleCommentDislike('${commentKey}', this)">
                                            <i class="fas fa-thumbs-down"></i>
                                        </button>
                                        <button onclick="window.VStv.showReplyBox(${video.id}, ${c.id})">Reply</button>
                                        ${isAuthor ? `<button class="comment-delete-btn" onclick="window.VStv.deleteComment(${video.id}, ${c.id})"><i class="fas fa-trash-alt"></i> Delete</button>` : ''}
                                    </div>
                                    <div id="reply-box-${c.id}"></div>
                                </div>
                            </div>
                        `}).join('')}
                        </div>
                    </div>
                </div>

                <div class="related-section">
                    <div class="related-title"><i class="fas fa-stream"></i> Related Videos</div>
                    <div class="related-list">
                        ${related.map(v => `
                            <div class="related-card" onclick="window.VStv.goToVideo(${v.id})">
                                <div class="related-thumb" style="background:${v.thumb}">
                                    <div class="related-thumb-img" style="background:${v.thumb};display:flex;align-items:center;justify-content:center">
                                        <i class="fas fa-play" style="font-size:14px;color:rgba(255,255,255,0.2)"></i>
                                    </div>
                                    <span class="related-duration">${v.duration}</span>
                                </div>
                                <div class="related-info">
                                    <div class="related-info-title">${v.title}</div>
                                    <div class="related-info-meta">
                                        ${v.channel}<br>
                                        ${formatViews(v.views)} views • ${timeAgo(v.daysAgo)}
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;

        // Animate progress bar on click
        const progressContainer = document.querySelector('.progress-bar-container');
        if (progressContainer) {
            progressContainer.addEventListener('click', function (e) {
                e.stopPropagation();
                const rect = this.getBoundingClientRect();
                const pct = ((e.clientX - rect.left) / rect.width) * 100;
                document.querySelector('.progress-bar').style.width = pct + '%';
            });
        }

        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Auto-play logic
        setTimeout(() => {
            const videoEl = document.getElementById(`html5-video-${id}`);
            if (videoEl) {
                videoEl.play().catch(err => console.log("Autoplay prevented by browser:", err));
                
                // Sync progress bar
                const bar = document.getElementById(`progress-bar-${id}`);
                const timeDisp = document.getElementById(`time-display-${id}`);
                videoEl.addEventListener('timeupdate', () => {
                    const pct = (videoEl.currentTime / videoEl.duration) * 100;
                    if (bar) bar.style.width = pct + '%';
                    if (timeDisp) {
                        const cur = Math.floor(videoEl.currentTime);
                        const dur = Math.floor(videoEl.duration || 0);
                        const format = s => `${Math.floor(s/60)}:${(s%60).toString().padStart(2,'0')}`;
                        timeDisp.textContent = `${format(cur)} / ${format(dur)}`;
                    }
                });
            } else {
                // For placeholder videos
                window.VStv.playVideo(id);
            }
        }, 500);

    }

    function renderComments(comments, videoId) {
        const list = document.getElementById('comments-list');
        if (!list) return;
        list.innerHTML = comments.map((c, ci) => {
            const isAuthor = state.currentUser && state.currentUser.name === c.author;
            const commentKey = c.id || `local-${ci}`;
            const isLiked = state.commentLikes[commentKey];
            const isDisliked = state.commentDislikes[commentKey];
            return `
                <div class="comment-item" id="comment-${c.id}">
                    <div class="comment-avatar">${(c.author || '?').charAt(0)}</div>
                    <div class="comment-body">
                        <div class="comment-author">${c.author} <span>${c.time}</span></div>
                        <div class="comment-text">${c.text}</div>
                        <div class="comment-actions">
                            <button class="comment-action-btn like ${isLiked ? 'active' : ''}" onclick="window.VStv.toggleCommentLike('${commentKey}', this)">
                                <i class="fas fa-thumbs-up"></i> <span>${c.likes || 0}</span>
                            </button>
                            <button class="comment-action-btn dislike ${isDisliked ? 'active' : ''}" onclick="window.VStv.toggleCommentDislike('${commentKey}', this)">
                                <i class="fas fa-thumbs-down"></i>
                            </button>
                            <button onclick="window.VStv.showReplyBox(${videoId}, ${c.id})">Reply</button>
                            ${isAuthor ? `<button class="comment-delete-btn" onclick="window.VStv.deleteComment(${videoId}, ${c.id})"><i class="fas fa-trash-alt"></i> Delete</button>` : ''}
                        </div>
                        <div id="reply-box-${c.id}"></div>
                    </div>
                </div>
            `}).join('');
    }

    function renderNotificationsPage() {
        // Generate dynamic notifications from actual data
        const notifications = [];
        const now = new Date();

        // Type 1: New video uploads from channels
        const recentVideos = [...state.allVideos].sort((a, b) => a.daysAgo - b.daysAgo).slice(0, 5);
        recentVideos.forEach(v => {
            notifications.push({
                type: 'upload',
                icon: 'fa-video',
                iconColor: 'var(--primary)',
                iconBg: 'var(--primary-dim)',
                avatar: v.channel.charAt(0),
                html: `<strong>${v.channel}</strong> uploaded a new video: <em>${v.title}</em>`,
                time: timeAgo(v.daysAgo),
                daysAgo: v.daysAgo,
                link: '#/video/' + v.id,
                unread: v.daysAgo <= 2
            });
        });

        // Type 2: Comment likes
        const commentChannels = CHANNELS.slice(0, 3);
        commentChannels.forEach((ch, i) => {
            const randomVideo = state.allVideos[Math.floor(Math.random() * state.allVideos.length)];
            if (randomVideo) {
                notifications.push({
                    type: 'like',
                    icon: 'fa-thumbs-up',
                    iconColor: '#3b82f6',
                    iconBg: 'rgba(59, 130, 246, 0.12)',
                    avatar: ch.name.charAt(0),
                    html: `<strong>${ch.name}</strong> liked your comment on <em>${randomVideo.title}</em>`,
                    time: timeAgo(i + 2),
                    daysAgo: i + 2,
                    link: '#/video/' + randomVideo.id,
                    unread: i < 1
                });
            }
        });

        // Type 3: New subscribers
        const subChannels = CHANNELS.slice(3, 6);
        subChannels.forEach((ch, i) => {
            notifications.push({
                type: 'subscribe',
                icon: 'fa-user-plus',
                iconColor: '#a855f7',
                iconBg: 'rgba(168, 85, 247, 0.12)',
                avatar: ch.name.charAt(0),
                html: `<strong>${ch.name}</strong> subscribed to your channel`,
                time: timeAgo(i + 4),
                daysAgo: i + 4,
                link: '#/profile/' + encodeURIComponent(ch.name),
                unread: false
            });
        });

        // Type 4: Video milestones
        const topVideos = [...state.allVideos].sort((a, b) => b.views - a.views).slice(0, 3);
        topVideos.forEach((v, i) => {
            const milestone = v.views >= 500000 ? '500K' : v.views >= 100000 ? '100K' : '10K';
            notifications.push({
                type: 'milestone',
                icon: 'fa-trophy',
                iconColor: '#f59e0b',
                iconBg: 'rgba(245, 158, 11, 0.12)',
                avatar: '🎉',
                html: `Your video <em>${v.title}</em> reached <strong>${milestone} views</strong>!`,
                time: timeAgo(i + 5),
                daysAgo: i + 5,
                link: '#/video/' + v.id,
                unread: false
            });
        });

        // Type 5: Channel mentions/replies
        const replyChannels = CHANNELS.slice(6, 9);
        replyChannels.forEach((ch, i) => {
            const randomVideo = state.allVideos[Math.floor(Math.random() * state.allVideos.length)];
            if (randomVideo) {
                notifications.push({
                    type: 'reply',
                    icon: 'fa-comment-dots',
                    iconColor: '#10b981',
                    iconBg: 'rgba(16, 185, 129, 0.12)',
                    avatar: ch.name.charAt(0),
                    html: `<strong>${ch.name}</strong> replied to your comment on <em>${randomVideo.title}</em>`,
                    time: timeAgo(i + 7),
                    daysAgo: i + 7,
                    link: '#/video/' + randomVideo.id,
                    unread: false
                });
            }
        });

        // Sort by recency
        notifications.sort((a, b) => a.daysAgo - b.daysAgo);

        const unreadCount = notifications.filter(n => n.unread).length;

        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-bell"></i> Notifications ${unreadCount > 0 ? `<span class="notif-badge-count">${unreadCount} new</span>` : ''}</h1>
                <div class="sort-controls">
                    <button class="sort-btn active" onclick="this.classList.add('active');this.nextElementSibling.classList.remove('active');document.querySelectorAll('.notification-item').forEach(el=>el.style.display='')">All</button>
                    <button class="sort-btn" onclick="this.classList.add('active');this.previousElementSibling.classList.remove('active');document.querySelectorAll('.notification-item').forEach(el=>{el.style.display=el.classList.contains('unread')?'':'none'})">Unread</button>
                </div>
            </div>
            <div class="notifications-list">
                ${notifications.map(n => `
                    <a href="${n.link}" class="notification-item ${n.unread ? 'unread' : ''}" onclick="event.preventDefault(); window.location.hash='${n.link}'">
                        <div class="notif-icon-wrapper" style="background:${n.iconBg}; color:${n.iconColor}">
                            <i class="fas ${n.icon}"></i>
                        </div>
                        <div class="notif-avatar-wrapper">${n.avatar.length > 1 ? `<span class="notif-emoji">${n.avatar}</span>` : `<div class="notif-avatar">${n.avatar}</div>`}</div>
                        <div class="notif-content">
                            <div class="notif-text">${n.html}</div>
                            <div class="notif-time"><i class="fas fa-clock"></i> ${n.time}</div>
                        </div>
                        <div class="notif-arrow"><i class="fas fa-chevron-right"></i></div>
                    </a>
                `).join('')}
            </div>
            ${notifications.length === 0 ? `
                <div class="empty-state">
                    <i class="fas fa-bell-slash"></i>
                    <h3>No Notifications</h3>
                    <p>You're all caught up! Check back later for updates.</p>
                </div>
            ` : ''}
        `;
    }

    function getConversations() {
        if (!state._conversations) {
            state._conversations = CHANNELS.slice(0, 8).map((ch, i) => {
                const msgs = [
                    { from: ch.name, text: 'Hey! Thanks for subscribing to my channel! 🎉', time: '2 hours ago', received: true },
                    { from: 'You', text: 'Love your content, keep it up!', time: '1 hour ago', received: false },
                    { from: ch.name, text: 'Thank you so much! New video coming this week.', time: '45 min ago', received: true },
                ];
                return {
                    id: i,
                    channel: ch.name,
                    avatar: ch.name.charAt(0),
                    verified: ch.verified,
                    lastMsg: msgs[msgs.length - 1].text,
                    lastTime: msgs[msgs.length - 1].time,
                    unread: i < 2 ? Math.floor(Math.random() * 3) + 1 : 0,
                    messages: msgs
                };
            });
        }
        return state._conversations;
    }

    function renderMessagesPage() {
        const conversations = getConversations();

        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-envelope"></i> Messages</h1>
            </div>
            <div class="messages-list-only">
                ${conversations.map(c => `
                    <div class="conversation-item ${c.unread ? 'has-unread' : ''}" onclick="window.location.hash = '#/message/${c.id}'">
                        <div class="conv-avatar">${c.avatar}</div>
                        <div class="conv-info">
                            <div class="conv-name">${c.channel} ${c.verified ? '<i class="fas fa-check-circle" style="color:var(--primary);font-size:11px"></i>' : ''}</div>
                            <div class="conv-last-msg">${c.lastMsg}</div>
                        </div>
                        <div class="conv-meta">
                            <div class="conv-time">${c.lastTime}</div>
                            ${c.unread ? `<div class="conv-unread-badge">${c.unread}</div>` : ''}
                        </div>
                    </div>
                `).join('')}
                ${conversations.length === 0 ? `
                    <div class="empty-state">
                        <i class="fas fa-comments"></i>
                        <h3>No Messages</h3>
                        <p>You have no active conversations.</p>
                    </div>
                ` : ''}
            </div>
        `;
    }

    function renderSingleMessagePage(id) {
        const conversations = getConversations();
        const conv = conversations.find(c => c.id === parseInt(id));
        if (!conv) {
            window.location.hash = '#/messages';
            return;
        }

        // Mark as read when opened
        conv.unread = 0;

        mainContent.innerHTML = `
            <div class="dedicated-chat-page">
                <div class="dedicated-chat-header">
                    <button class="btn-back-chat" onclick="window.location.hash = '#/messages'"><i class="fas fa-arrow-left"></i></button>
                    <div class="chat-header-userinfo">
                        <div class="chat-header-avatar">${conv.avatar}</div>
                        <div class="chat-header-text">
                            <div class="chat-header-name">${conv.channel} ${conv.verified ? '<i class="fas fa-check-circle" style="color:var(--primary);font-size:12px"></i>' : ''}</div>
                            <div class="chat-header-status">Online</div>
                        </div>
                    </div>
                    <div class="chat-settings-dropdown-wrapper">
                        <div class="chat-settings-toggle" onclick="this.nextElementSibling.classList.toggle('active')">
                            <i class="fas fa-ellipsis-v"></i>
                        </div>
                        <div class="chat-settings-dropdown">
                            <button onclick="window.VStv.showToast('Marked as unread'); this.parentElement.classList.remove('active');"><i class="fas fa-envelope"></i> Mark as unread</button>
                            <button onclick="window.VStv.showToast('Notifications muted'); this.parentElement.classList.remove('active');"><i class="fas fa-bell-slash"></i> Mute discussion</button>
                            <button onclick="window.VStv.showToast('User reported'); this.parentElement.classList.remove('active');"><i class="fas fa-flag"></i> Report user</button>
                            <button class="danger" onclick="window.VStv.showToast('Conversation deleted'); window.location.hash = '#/messages';"><i class="fas fa-trash"></i> Delete chat</button>
                        </div>
                    </div>
                </div>
                <div class="dedicated-chat-messages" id="conv-messages">
                    ${conv.messages.map(m => `
                        <div class="chat-message ${m.received ? 'received' : 'sent'}">
                            ${m.text}
                            <span class="msg-time">${m.time}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="conv-input-area">
                    <input type="text" id="conv-reply-input" placeholder="Type a message..." autocomplete="off">
                    <button onclick="window.VStv.sendConversationReply(${conv.id})"><i class="fas fa-paper-plane"></i></button>
                </div>
            </div>
        `;

        const msgsEl = document.getElementById('conv-messages');
        if (msgsEl) msgsEl.scrollTop = msgsEl.scrollHeight;

        const input = document.getElementById('conv-reply-input');
        if (input) {
            input.addEventListener('keypress', e => {
                if (e.key === 'Enter') window.VStv.sendConversationReply(conv.id);
            });
            input.focus();
        }

        // Close dropdown when clicking outside
        document.addEventListener('click', function closeDropdown(e) {
            const wrapper = document.querySelector('.chat-settings-dropdown-wrapper');
            if (wrapper && !wrapper.contains(e.target)) {
                wrapper.querySelector('.chat-settings-dropdown').classList.remove('active');
            }
            if (!document.querySelector('.dedicated-chat-page')) {
                document.removeEventListener('click', closeDropdown);
            }
        });
    }

    function renderCategoriesPage() {
        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-th-large"></i> Categories</h1>
            </div>
            <div class="categories-grid">
                ${CATEGORIES.map(c => `
                    <div class="category-card" onclick="window.VStv.filterByCategory('${c.name}')">
                        <div class="category-icon"><i class="fas ${c.icon}"></i></div>
                        <div class="category-card-info">
                            <h3>${c.name}</h3>
                            <p>${c.count.toLocaleString()} videos</p>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderChannelsPage() {
        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-tv"></i> Channels</h1>
            </div>
            <div class="channels-grid">
                ${CHANNELS.map((ch, i) => `
                    <div class="channel-card" onclick="window.VStv.goToProfile('${ch.name}')">
                        <div class="channel-card-avatar">${ch.name.charAt(0)}</div>
                        <div class="channel-card-name">${ch.name} ${ch.verified ? '<i class="fas fa-check-circle" style="color:var(--primary);font-size:14px"></i>' : ''}</div>
                        <div class="channel-card-stats">${ch.subs} subscribers • ${ch.videos} videos</div>
                        <button class="btn-subscribe ${state.subscriptions.includes(ch.name) ? 'subscribed' : ''}" onclick="event.stopPropagation();window.VStv.toggleSubscribe('${ch.name}')">
                            ${state.subscriptions.includes(ch.name) ? 'Subscribed' : 'Subscribe'}
                        </button>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderPlaylistsPage() {
        const playlists = [
            { name: 'Best of 2026', count: 24, views: '45K' },
            { name: 'Top Documentaries', count: 18, views: '32K' },
            { name: 'Music Essentials', count: 42, views: '89K' },
            { name: 'Gaming Highlights', count: 36, views: '67K' },
            { name: 'Travel Adventures', count: 15, views: '23K' },
            { name: 'Cooking Masterclass', count: 28, views: '41K' },
            { name: 'Tech Reviews', count: 31, views: '56K' },
            { name: 'Fitness Goals', count: 20, views: '34K' },
            { name: 'Art & Design', count: 22, views: '19K' },
            { name: 'Thriller Collection', count: 16, views: '28K' },
            { name: 'Animation Picks', count: 34, views: '51K' },
            { name: 'Chill Vibes', count: 45, views: '73K' },
        ];

        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-list"></i> Playlists</h1>
            </div>
            <div class="video-grid">
                ${playlists.map((pl, i) => `
                    <div class="playlist-card" onclick="window.VStv.showToast('Opening playlist: ${pl.name}')">
                        <div class="playlist-thumb" style="background:${generateThumbColor(i + 100)}">
                            <div class="playlist-count-overlay">
                                <i class="fas fa-play"></i>
                                <span>${pl.count}</span>
                            </div>
                        </div>
                        <div class="playlist-info">
                            <h3>${pl.name}</h3>
                            <p>${pl.count} videos • ${pl.views} views</p>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderFavoritesPage() {
        const favVideos = state.allVideos.filter(v => state.favorites.includes(v.id));

        if (favVideos.length === 0) {
            mainContent.innerHTML = `
                <div class="page-header">
                    <h1><i class="fas fa-heart"></i> My Favorites</h1>
                </div>
                <div class="empty-state">
                    <i class="fas fa-heart"></i>
                    <h3>No Favorites Yet</h3>
                    <p>Start adding videos to your favorites by clicking the heart icon on any video.</p>
                </div>
            `;
            return;
        }

        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-heart"></i> My Favorites <span style="color:var(--text-muted);font-size:16px;font-weight:400">(${favVideos.length})</span></h1>
            </div>
            <div class="video-grid">
                ${favVideos.map(v => renderVideoCard(v)).join('')}
            </div>
        `;
    }

    function renderWatchLaterPage() {
        const watchLaterVideos = state.allVideos.filter(v => state.watchLater.includes(v.id));

        if (watchLaterVideos.length === 0) {
            mainContent.innerHTML = `
                <div class="page-header">
                    <h1><i class="fas fa-clock"></i> Watch Later</h1>
                </div>
                <div class="empty-state">
                    <i class="fas fa-clock"></i>
                    <h3>Watch Later is Empty</h3>
                    <p>Save videos to watch them later by clicking the clock icon.</p>
                </div>
            `;
            return;
        }

        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-clock"></i> Watch Later <span style="color:var(--text-muted);font-size:16px;font-weight:400">(${watchLaterVideos.length})</span></h1>
            </div>
            <div class="video-grid">
                ${watchLaterVideos.map(v => renderVideoCard(v)).join('')}
            </div>
        `;
    }

    function renderSearchResults(query) {
        const q = query.toLowerCase();
        const results = state.allVideos.filter(v => {
            const titleMatch = v.title && v.title.toLowerCase().includes(q);
            const channelMatch = v.channel && v.channel.toLowerCase().includes(q);
            const categoryMatch = v.category && v.category.toLowerCase().includes(q);
            const descMatch = v.description && v.description.toLowerCase().includes(q);
            const tagsMatch = v.tags && v.tags.toLowerCase().includes(q);
            return titleMatch || channelMatch || categoryMatch || descMatch || tagsMatch;
        });

        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-search"></i> Search: "${query}" <span style="color:var(--text-muted);font-size:16px;font-weight:400">(${results.length} results)</span></h1>
            </div>
            ${results.length > 0 ? `
                <div class="video-grid">
                    ${results.map(v => renderVideoCard(v)).join('')}
                </div>
            ` : `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <h3>No Results Found</h3>
                    <p>Try different keywords or browse our categories.</p>
                </div>
            `}
        `;
    }

    function renderProfilePage(channelName, tab = 'videos') {
        // Find channel details
        let channelObj = CHANNELS.find(c => c.name === channelName);
        if (!channelObj) {
            channelObj = { name: channelName, subs: formatViews(Math.floor(Math.random() * 500000) + 10000), videos: Math.floor(Math.random() * 200) + 10 };
        }

        const channelVideos = state.allVideos.filter(v => v.channel === channelName);
        const isSubbed = state.subscriptions.includes(channelName);
        const isFriend = state.friends.includes(channelName);

        const tabs = [
            { id: 'videos', label: 'Videos', icon: 'fa-video' },
            { id: 'playlists', label: 'Playlists', icon: 'fa-list-ul' },
            { id: 'community', label: 'Community', icon: 'fa-users' },
            { id: 'about', label: 'About', icon: 'fa-info-circle' }
        ];

        let tabContent = '';
        switch (tab) {
            case 'playlists':
                tabContent = `
                    <div class="empty-state">
                        <i class="fas fa-list-ol"></i>
                        <h3>No Public Playlists</h3>
                        <p>This channel hasn't created any playlists yet.</p>
                    </div>
                `;
                break;
            case 'community':
                tabContent = `
                    <div class="community-post-card" style="background:var(--bg-card); padding:20px; border-radius:var(--radius-lg); border:1px solid var(--border-color); margin-bottom:16px;">
                        <div class="channel-info-card" style="margin-bottom:12px; cursor:default;">
                            <div class="channel-info-avatar" style="width:36px; height:36px; font-size:14px;">${channelName.charAt(0)}</div>
                            <div class="channel-info-details">
                                <div class="channel-info-name" style="font-size:14px;">${channelName} <span style="font-size:11px; font-weight:400; color:var(--text-muted); margin-left:8px;">2 days ago</span></div>
                            </div>
                        </div>
                        <p style="font-size:14px; line-height:1.6; color:var(--text-primary);">Thanks everyone for the support on the last video! We are working on something huge for next week. 🚀 #StayTuned</p>
                        <div style="display:flex; gap:16px; margin-top:16px; color:var(--text-muted); font-size:13px;">
                            <span><i class="fas fa-thumbs-up"></i> 1.2K</span>
                            <span><i class="fas fa-comment"></i> 84</span>
                        </div>
                    </div>
                    <div class="community-post-card" style="background:var(--bg-card); padding:20px; border-radius:var(--radius-lg); border:1px solid var(--border-color);">
                        <p style="font-size:14px; line-height:1.6; color:var(--text-primary);">New vlog is coming out tomorrow. Get ready for some epic drone shots! 📸</p>
                        <div style="display:flex; gap:16px; margin-top:16px; color:var(--text-muted); font-size:13px;">
                            <span><i class="fas fa-thumbs-up"></i> 856</span>
                            <span><i class="fas fa-comment"></i> 32</span>
                        </div>
                    </div>
                `;
                break;
            case 'about':
                tabContent = `
                    <div class="about-section" style="display:grid; grid-template-columns: 2fr 1fr; gap:32px;">
                        <div class="about-desc">
                            <h3 style="margin-bottom:12px; font-size:18px;">Description</h3>
                            <p style="font-size:14px; line-height:1.8; color:var(--text-secondary);">
                                Welcome to the official VStv channel of <strong>${channelName}</strong>. 
                                We are dedicated to providing high-quality content that entertains and informs our community. 
                                Our team works hard to bring you new videosทุก week across varied categories. 
                                <br><br>
                                Join our growing community by subscribing and joining the conversation in the comments!
                            </p>
                            <h3 style="margin-top:24px; margin-bottom:12px; font-size:18px;">Links</h3>
                            <div style="display:flex; flex-direction:column; gap:12px;">
                                <a href="#" onclick="event.preventDefault()" style="color:var(--primary); font-size:14px; text-decoration:none;"><i class="fab fa-instagram"></i> Instagram</a>
                                <a href="#" onclick="event.preventDefault()" style="color:var(--primary); font-size:14px; text-decoration:none;"><i class="fab fa-twitter"></i> Twitter</a>
                                <a href="#" onclick="event.preventDefault()" style="color:var(--primary); font-size:14px; text-decoration:none;"><i class="fas fa-globe"></i> Website</a>
                            </div>
                        </div>
                        <div class="about-stats">
                            <h3 style="margin-bottom:12px; font-size:18px;">Stats</h3>
                            <div style="border-bottom:1px solid var(--border-color); padding:12px 0; font-size:14px;">Jointed Feb 14, 2024</div>
                            <div style="border-bottom:1px solid var(--border-color); padding:12px 0; font-size:14px;">12,456,892 views</div>
                            <div style="padding:12px 0; font-size:14px;"><i class="fas fa-flag"></i> Reported</div>
                        </div>
                    </div>
                `;
                break;
            default: // videos
                tabContent = `
                    <div class="video-grid">
                        ${channelVideos.length > 0
                        ? channelVideos.map(v => renderVideoCard(v)).join('')
                        : '<div class="empty-state"><h3>No videos yet</h3></div>'}
                    </div>
                `;
        }

        mainContent.innerHTML = `
            <div class="profile-header">
                <div class="profile-banner"></div>
                <div class="profile-info-container">
                    <div class="profile-avatar-large">${channelName.charAt(0)}</div>
                    <div class="profile-details">
                        <h1 class="profile-name">${channelName} <i class="fas fa-check-circle verified-badge" style="font-size:16px;"></i></h1>
                        <p class="profile-stats">${channelObj.subs} subscribers • ${channelObj.videos} videos</p>
                        <p class="profile-bio">Welcome to the official channel of ${channelName}. We upload the best content every single week. Make sure to subscribe and turn on notifications!</p>
                    </div>
                    <div class="profile-actions">
                        ${(state.currentUser && state.currentUser.name === channelName)
                ? `<button class="btn-secondary profile-btn" id="btn-edit-profile-trigger"><i class="fas fa-edit"></i> Edit Profile</button>`
                : `<button class="btn-primary profile-btn ${isSubbed ? 'subscribed' : ''}" onclick="window.VStv.toggleSubscribe('${channelName}', true)">
                                ${isSubbed ? '<i class="fas fa-bell"></i> Subscribed' : 'Subscribe'}
                              </button>`
            }
                        ${(!state.currentUser || state.currentUser.name !== channelName) ? `<button class="btn-secondary profile-btn ${isFriend ? 'friend-added' : ''}" onclick="window.VStv.toggleFriend('${channelName}')">
                            ${isFriend ? '<i class="fas fa-user-check"></i> Friends' : '<i class="fas fa-user-plus"></i> Add Friend'}
                        </button>` : ''}
                        <button class="btn-secondary profile-btn" onclick="window.VStv.messageUser('${channelName}')">
                            <i class="fas fa-envelope"></i> Message
                        </button>
                    </div>
                </div>
            </div>
            
            <div class="profile-tabs">
                ${tabs.map(t => `
                    <a href="#/channel/${encodeURIComponent(channelName)}/${t.id}" class="profile-tab ${tab === t.id ? 'active' : ''}">
                        ${t.label}
                    </a>
                `).join('')}
            </div>

            <div class="tab-content-area" style="margin-top:24px;">
                ${tabContent}
            </div>
        `;
    }

    function renderSettingsPage() {
        mainContent.innerHTML = `
            <div class="page-header">
                <h1><i class="fas fa-cog"></i> Account Settings</h1>
            </div>
            <div class="settings-container" style="max-width:800px; margin-top:24px;">
                <div class="channel-info-card" style="margin-bottom:24px; cursor:default;">
                    <div class="channel-info-avatar">${state.currentUser ? state.currentUser.name.charAt(0) : 'G'}</div>
                    <div class="channel-info-details">
                        <div class="channel-info-name">${state.currentUser ? state.currentUser.name : 'Guest User'} <i class="fas fa-check-circle verified-badge"></i></div>
                        <div class="channel-info-subs">${state.currentUser ? state.currentUser.email : 'Log in to manage your account'}</div>
                    </div>
                </div>

                <div class="sidebar-section">
                    <h3 class="sidebar-title">Personal Information</h3>
                    <div class="settings-item" style="background:var(--bg-card); padding:16px; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div>
                                <div style="font-weight:600; color:var(--text-primary);">Username</div>
                                <div style="font-size:13px; color:var(--text-muted);">This is your public display name.</div>
                            </div>
                            <button class="btn-secondary" onclick="window.VStv.showToast('Feature coming soon!')">Change</button>
                        </div>
                    </div>
                    <div class="settings-item" style="background:var(--bg-card); padding:16px; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div>
                                <div style="font-weight:600; color:var(--text-primary);">Email Address</div>
                                <div style="font-size:13px; color:var(--text-muted);">The primary email associated with your account.</div>
                            </div>
                            <button class="btn-secondary" onclick="window.VStv.showToast('Feature coming soon!')">Update</button>
                        </div>
                    </div>
                </div>

                <div class="sidebar-section">
                    <h3 class="sidebar-title">Preferences</h3>
                    <div class="settings-item" style="background:var(--bg-card); padding:16px; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div>
                                <div style="font-weight:600; color:var(--text-primary);">Theme Mode</div>
                                <div style="font-size:13px; color:var(--text-muted);">Switch between dark and light themes.</div>
                            </div>
                            <button class="btn-primary" onclick="window.VStv.handleThemeToggle()">Toggle Theme</button>
                        </div>
                    </div>
                    <div class="settings-item" style="background:var(--bg-card); padding:16px; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div>
                                <div style="font-weight:600; color:var(--text-primary);">Autoplay Videos</div>
                                <div style="font-size:13px; color:var(--text-muted);">Automatically play the next recommended video.</div>
                            </div>
                            <button class="btn-secondary" onclick="window.VStv.showToast('Preference updated!')">On</button>
                        </div>
                    </div>
                </div>

                <div class="sidebar-section">
                    <h3 class="sidebar-title">Privacy & Security</h3>
                    <button class="btn-secondary" style="width:100%; text-align:left; padding:12px 16px; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:12px;" onclick="window.VStv.showToast('Security settings updated!')">Change Password</button>
                    <button class="btn-secondary" style="width:100%; text-align:left; padding:12px 16px; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:12px;" onclick="window.VStv.showToast('Privacy preferences saved!')">Manage Privacy</button>
                    <button class="btn-secondary" style="width:100%; text-align:left; padding:12px 16px; border-radius:var(--radius-md); border:1px solid #e74c3c; color:#e74c3c;" onclick="if(confirm('Are you sure you want to delete your account? This action cannot be undone.')) window.VStv.showToast('Request received!')">Delete Account</button>
                </div>
            </div>
        `;
    }

    // ===== SIDEBAR =====
    function renderSidebar() {
        const tagsContainer = document.getElementById('sidebar-tags');
        const channelsContainer = document.getElementById('sidebar-channels');

        tagsContainer.innerHTML = CATEGORIES.slice(0, 15).map(c => `
            <div class="tag-item" onclick="window.VStv.filterByCategory('${c.name}')">
                <i class="fas ${c.icon}" style="width:16px;text-align:center;font-size:12px;color:var(--primary)"></i>
                ${c.name}
                <span class="tag-count">${c.count > 1000 ? (c.count / 1000).toFixed(1) + 'K' : c.count}</span>
            </div>
        `).join('');

        channelsContainer.innerHTML = CHANNELS.slice(0, 6).map(ch => `
            <div class="channel-item" onclick="window.VStv.filterByChannel('${ch.name}')">
                <div class="channel-avatar">${ch.name.charAt(0)}</div>
                <div class="channel-item-info">
                    <div class="channel-item-name">${ch.name}</div>
                    <div class="channel-item-count">${ch.subs} subs</div>
                </div>
            </div>
        `).join('');
    }

    // ===== ROUTER =====
    async function router() {
        const hash = window.location.hash || '#/';

        // Track previous non-video page for back button
        const parts = hash.slice(2).split('/');
        const page = parts[0] || 'home';
        const param = parts[1];
        const tab = parts[2];

        if (page !== 'video') {
            lastNonVideoHash = hash;
        }

        state.currentPage = page;
        state.currentVideoPage = 1;

        document.body.classList.toggle('no-sidebar', page === 'video');

        // Update nav active
        document.querySelectorAll('.nav-link').forEach(l => {
            l.classList.toggle('active', l.dataset.page === page || (page === '' && l.dataset.page === 'home'));
        });

        switch (page) {
            case '':
            case 'home':
                renderHomePage('trending');
                break;
            case 'trending':
                renderHomePage('trending');
                break;
            case 'newest':
                renderHomePage('newest');
                break;
            case 'popular':
                renderHomePage('popular');
                break;
            case 'categories':
                renderCategoriesPage();
                break;
            case 'channels':
                renderChannelsPage();
                break;
            case 'playlists':
                renderPlaylistsPage();
                break;
            case 'favorites':
                renderFavoritesPage();
                break;
            case 'watch-later':
                renderWatchLaterPage();
                break;
            case 'video':
                await renderVideoPage(parseInt(param));
                break;
            case 'notifications':
                renderNotificationsPage();
                break;
            case 'messages':
                renderMessagesPage();
                break;
            case 'message':
                renderSingleMessagePage(param);
                break;
            case 'search':
                renderSearchResults(decodeURIComponent(param || ''));
                break;
            case 'category':
                state.searchQuery = decodeURIComponent(param || '');
                renderSearchResults(state.searchQuery);
                break;
            case 'profile':
            case 'channel':
                renderProfilePage(decodeURIComponent(param), tab || 'videos');
                break;
            case 'settings':
                renderSettingsPage();
                break;
            case 'auth':
                if (param === 'google') renderGoogleAuthSelection();
                break;
            default:
                renderHomePage('trending');
        }
    }

    // ===== EVENT HANDLERS =====

    // Modals
    function openModal(id) {
        document.getElementById(id).classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeModal(id) {
        document.getElementById(id).classList.remove('active');
        document.body.style.overflow = '';
    }

    // Login modal
    document.getElementById('btn-login-top').addEventListener('click', e => { e.preventDefault(); openModal('modal-login'); });
    document.getElementById('btn-login-header').addEventListener('click', e => { e.preventDefault(); openModal('modal-login'); });
    document.getElementById('btn-messages').addEventListener('click', e => { e.preventDefault(); window.location.hash = '#/messages'; });
    document.getElementById('btn-notifications').addEventListener('click', e => { e.preventDefault(); window.location.hash = '#/notifications'; });
    document.getElementById('modal-login-close').addEventListener('click', () => closeModal('modal-login'));
    document.getElementById('switch-to-register').addEventListener('click', e => { e.preventDefault(); closeModal('modal-login'); openModal('modal-register'); });

    // Register modal
    document.getElementById('btn-register-top').addEventListener('click', e => { e.preventDefault(); openModal('modal-register'); });
    document.getElementById('modal-register-close').addEventListener('click', () => closeModal('modal-register'));
    document.getElementById('switch-to-login').addEventListener('click', e => { e.preventDefault(); closeModal('modal-register'); openModal('modal-login'); });

    // Upload modal
    document.getElementById('nav-upload-top').addEventListener('click', e => { e.preventDefault(); openModal('modal-upload'); });
    document.getElementById('modal-upload-close').addEventListener('click', () => closeModal('modal-upload'));

    // Close modals on overlay click
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', e => {
            if (e.target === overlay) closeModal(overlay.id);
        });
    });

    // ===== REAL GOOGLE SIGN-IN =====
    function triggerGoogleSignIn() {
        if (!GOOGLE_CLIENT_ID) {
            showToast('Google Sign-In requires a Client ID. Configure GOOGLE_CLIENT_ID in app.js');
            return;
        }
        if (typeof google === 'undefined' || !google.accounts) {
            showToast('Google Sign-In library not loaded. Please refresh the page.');
            return;
        }
        try {
            const tokenClient = google.accounts.oauth2.initTokenClient({
                client_id: GOOGLE_CLIENT_ID,
                scope: 'email profile openid',
                callback: async (tokenResponse) => {
                    if (tokenResponse.error) {
                        showToast('Google Sign-In cancelled.');
                        return;
                    }
                    try {
                        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                            headers: { Authorization: `Bearer ${tokenResponse.access_token}` }
                        });
                        const profile = await res.json();
                        const user = {
                            id: 'google_' + profile.sub,
                            name: profile.name,
                            email: profile.email,
                            avatar: profile.picture,
                            provider: 'google'
                        };
                        const result = await postData('/login', user);
                        if (result && result.success) {
                            state.currentUser = user;
                            localStorage.setItem('vstv_user', JSON.stringify(state.currentUser));
                            showToast(`Welcome, ${user.name}!`);
                            closeModal('modal-login');
                            closeModal('modal-register');
                            await syncInteractions();
                            renderHeaderAuth();
                            window.location.hash = '#/';
                        }
                    } catch (e) {
                        console.error('Google auth error:', e);
                        showToast('Google Sign-In failed.');
                    }
                }
            });
            tokenClient.requestAccessToken();
        } catch (e) {
            console.error('Google Sign-In error:', e);
            showToast('Google Sign-In failed to initialize.');
        }
    }

    // Attach Google auth to all google buttons
    document.querySelectorAll('.btn-social i.fa-google').forEach(icon => {
        icon.parentElement.addEventListener('click', (e) => {
            e.preventDefault();
            triggerGoogleSignIn();
        });
    });

    // Mock Twitter/other social
    document.querySelectorAll('.btn-social i.fa-twitter').forEach(icon => {
        icon.parentElement.addEventListener('click', () => showToast('Twitter login simulation complete!'));
    });

    // Upload drop zone
    const dropZone = document.getElementById('upload-drop-zone');
    const fileInput = document.getElementById('upload-file');
    const defaultZone = document.getElementById('upload-zone-default');
    const selectedZone = document.getElementById('upload-zone-selected');
    const fileNameDisplay = document.getElementById('selected-file-name');
    const fileSizeDisplay = document.getElementById('selected-file-size');
    const removeFileBtn = document.getElementById('btn-remove-file');

    function handleFileUpload(file) {
        if (!file) return;
        if (!file.type.startsWith('video/')) {
            showToast('Please select a valid video file (MP4, WebM, etc.)');
            if (fileInput) fileInput.value = '';
            return;
        }

        if (fileNameDisplay) fileNameDisplay.textContent = file.name;
        if (fileSizeDisplay) fileSizeDisplay.textContent = (file.size / (1024 * 1024)).toFixed(2) + ' MB';
        if (defaultZone) defaultZone.style.display = 'none';
        if (selectedZone) {
            selectedZone.style.display = 'flex';
            selectedZone.style.flexDirection = 'column';
            selectedZone.style.alignItems = 'center';
            selectedZone.style.justifyContent = 'center';
        }
        if (dropZone) dropZone.classList.add('file-selected');
        showToast('Video accepted: ' + file.name);
    }

    function resetUploadZone() {
        if (fileInput) fileInput.value = '';
        if (defaultZone) defaultZone.style.display = 'flex';
        if (selectedZone) selectedZone.style.display = 'none';
        if (dropZone) dropZone.classList.remove('file-selected');
    }

    if (dropZone) {
        dropZone.addEventListener('click', (e) => {
            if (e.target.closest('#btn-remove-file')) return;
            if (fileInput) fileInput.click();
        });

        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
        dropZone.addEventListener('drop', e => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                handleFileUpload(e.dataTransfer.files[0]);
            }
        });
    }

    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                handleFileUpload(e.target.files[0]);
            }
        });
    }

    if (removeFileBtn) {
        removeFileBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            resetUploadZone();
        });
    }

    // Form submissions
    document.getElementById('login-form').addEventListener('submit', async e => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        const result = await postData('/login', { email, password, provider: 'internal' });
        if (result && result.success) {
            state.currentUser = result.user;
            localStorage.setItem('vstv_user', JSON.stringify(state.currentUser));
            showToast(`Welcome back, ${state.currentUser.name}!`);
            closeModal('modal-login');
            await syncInteractions();
            renderHeaderAuth();
            renderHomePage('trending');
        } else {
            showToast('Invalid email or password.');
        }
    });

    document.getElementById('register-form').addEventListener('submit', async e => {
        e.preventDefault();
        const username = document.getElementById('reg-username').value;
        const email = document.getElementById('reg-email').value;
        const password = document.getElementById('reg-password').value;
        const confirm = document.getElementById('reg-confirm').value;

        if (password !== confirm) {
            showToast('Passwords do not match.');
            return;
        }

        const result = await postData('/register', { username, email, password });
        if (result && result.success) {
            state.currentUser = result.user;
            localStorage.setItem('vstv_user', JSON.stringify(state.currentUser));
            showToast('Account created successfully! Welcome to VStv.');
            closeModal('modal-register');
            await syncInteractions();
            renderHeaderAuth();
            renderHomePage('trending');
        } else {
            showToast(result?.error || 'Registration failed.');
        }
    });

    document.getElementById('upload-form').addEventListener('submit', async e => {
        e.preventDefault();

        if (!state.currentUser) {
            showToast('You must be logged in to upload videos.');
            closeModal('modal-upload');
            openModal('modal-login');
            return;
        }

        const videoFileInput = document.getElementById('upload-file');
        if (videoFileInput.files.length === 0) {
            showToast('Please select a video file or drop it into the upload zone.');
            return;
        }

        const titleInput = document.getElementById('upload-title');
        const descInput = document.getElementById('upload-desc');
        const catInput = document.getElementById('upload-category');
        const tagsInput = document.getElementById('upload-tags');

        if (!titleInput.value.trim()) {
            showToast('Please enter a video title.');
            return;
        }

        // Build FormData with actual video file
        const formData = new FormData();
        formData.append('video', videoFileInput.files[0]);
        formData.append('title', titleInput.value.trim());
        formData.append('description', descInput ? descInput.value : '');
        formData.append('category', catInput ? catInput.value : '');
        formData.append('tags', tagsInput ? tagsInput.value : '');
        formData.append('channel', state.currentUser.name);
        formData.append('quality', '1080p');
        formData.append('thumb', `hsl(${Math.floor(Math.random() * 360)}, 35%, 20%)`);

        const btn = e.target.querySelector('button[type="submit"]');
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
        btn.disabled = true;

        try {
            const resp = await fetch(`${API_BASE}/videos/upload`, {
                method: 'POST',
                body: formData
            });
            const result = await resp.json();

            if (result && result.success) {
                showToast('🎉 Video uploaded successfully!');

                // Clear form
                if (titleInput) titleInput.value = '';
                if (descInput) descInput.value = '';
                if (catInput) catInput.value = '';
                if (tagsInput) tagsInput.value = '';

                resetUploadZone();
                closeModal('modal-upload');

                // Refresh data
                const videos = await fetchData('/videos');
                if (videos) {
                    state.allVideos = videos;
                    if (state.currentPage === 'home' || state.currentPage === 'newest' || state.currentPage === 'trending') {
                        renderHomePage('trending');
                    } else if ((state.currentPage === 'channel' || state.currentPage === 'profile')) {
                        renderProfilePage(state.currentUser.name);
                    }
                }
                // Navigate to the new video
                if (result.id) {
                    window.location.hash = '#/video/' + result.id;
                }
            } else {
                showToast('Upload failed: ' + (result.error || 'Unknown error'));
            }
        } catch (error) {
            console.error('[UPLOAD] Error:', error);
            showToast('Upload failed. Please try again.');
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    });

    // Password toggle
    document.querySelectorAll('.toggle-password').forEach(btn => {
        btn.addEventListener('click', function () {
            const input = this.parentElement.querySelector('input');
            const icon = this.querySelector('i');
            if (input.type === 'password') {
                input.type = 'text';
                icon.classList.replace('fa-eye', 'fa-eye-slash');
            } else {
                input.type = 'password';
                icon.classList.replace('fa-eye-slash', 'fa-eye');
            }
        });
    });

    // Search
    const searchInput = document.getElementById('search-input');
    const searchBtn = document.getElementById('search-btn');

    function doSearch() {
        const q = searchInput.value.trim();
        if (q) {
            window.location.hash = '#/search/' + encodeURIComponent(q);
            hideSuggestions();
        }
    }

    const suggestionsEl = document.getElementById('search-suggestions');

    function showSuggestions(query) {
        if (!query || query.length < 1) { hideSuggestions(); return; }
        const q = query.toLowerCase();
        const videoMatches = state.allVideos.filter(v => v.title.toLowerCase().includes(q)).slice(0, 4);
        const channelMatches = CHANNELS.filter(c => c.name.toLowerCase().includes(q)).slice(0, 2);
        const catMatches = CATEGORIES.filter(c => c.name.toLowerCase().includes(q)).slice(0, 2);

        if (videoMatches.length === 0 && channelMatches.length === 0 && catMatches.length === 0) { hideSuggestions(); return; }

        let html = '';
        if (catMatches.length > 0) {
            html += `<div class="suggestion-group"><div class="suggestion-group-title">Categories</div>`;
            catMatches.forEach(c => { html += `<div class="suggestion-item" data-type="search" data-value="${c.name}"><i class="fas ${c.icon} suggestion-icon"></i><span>${c.name}</span></div>`; });
            html += `</div>`;
        }
        if (channelMatches.length > 0) {
            html += `<div class="suggestion-group"><div class="suggestion-group-title">Channels</div>`;
            channelMatches.forEach(c => { html += `<div class="suggestion-item" data-type="profile" data-value="${c.name}"><i class="fas fa-tv suggestion-icon"></i><span>${c.name}</span>${c.verified ? '<i class="fas fa-check-circle" style="color:var(--primary);font-size:10px;margin-left:4px"></i>' : ''}</div>`; });
            html += `</div>`;
        }
        if (videoMatches.length > 0) {
            html += `<div class="suggestion-group"><div class="suggestion-group-title">Videos</div>`;
            videoMatches.forEach(v => { html += `<div class="suggestion-item" data-type="video" data-value="${v.id}"><i class="fas fa-play suggestion-icon"></i><span>${v.title}</span></div>`; });
            html += `</div>`;
        }

        suggestionsEl.innerHTML = html;
        suggestionsEl.classList.add('active');

        suggestionsEl.querySelectorAll('.suggestion-item').forEach(item => {
            item.addEventListener('click', () => {
                const type = item.dataset.type;
                const val = item.dataset.value;
                if (type === 'video') window.location.hash = '#/video/' + val;
                else if (type === 'profile') window.location.hash = '#/profile/' + encodeURIComponent(val);
                else window.location.hash = '#/search/' + encodeURIComponent(val);
                hideSuggestions();
                searchInput.value = '';
            });
        });
    }

    function hideSuggestions() {
        suggestionsEl.classList.remove('active');
        suggestionsEl.innerHTML = '';
    }

    searchBtn.addEventListener('click', doSearch);
    searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') { doSearch(); hideSuggestions(); } });
    searchInput.addEventListener('input', () => { showSuggestions(searchInput.value.trim()); });
    searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) showSuggestions(searchInput.value.trim()); });
    document.addEventListener('click', (e) => { if (!document.getElementById('search-container').contains(e.target)) hideSuggestions(); });

    // Back to top
    const backTopBtn = document.getElementById('btn-back-top');
    window.addEventListener('scroll', () => {
        backTopBtn.classList.toggle('visible', window.scrollY > 400);
    });
    backTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    function populateUploadCategories() {
        const uploadCat = document.getElementById('upload-category');
        if (!uploadCat) return;
        uploadCat.innerHTML = '<option value="">Select category</option>';
        CATEGORIES.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.name;
            opt.textContent = c.name;
            uploadCat.appendChild(opt);
        });
    }

    function populateVerifyCategories() {
        const verifyCat = document.getElementById('verify-category');
        if (!verifyCat) return;
        verifyCat.innerHTML = '<option value="">Select your primary category</option>';
        CATEGORIES.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.name;
            opt.textContent = c.name;
            verifyCat.appendChild(opt);
        });
    }

    // ===== TOAST =====
    function showToast(message) {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    // ===== PUBLIC API =====
    window.VStv = {
        goToVideo(id) {
            window.location.hash = '#/video/' + id;
        },

        goToProfile(channelName) {
            window.location.hash = '#/profile/' + encodeURIComponent(channelName);
        },

        async toggleSubscribe(channelName, isProfilePage = false) {
            if (!state.currentUser) {
                showToast('Please login to subscribe.');
                openModal('modal-login');
                return;
            }
            const idx = state.subscriptions.indexOf(channelName);
            const active = idx === -1;

            if (!active) {
                state.subscriptions.splice(idx, 1);
                showToast('Unsubscribed from ' + channelName);
            } else {
                state.subscriptions.push(channelName);
                showToast('Subscribed to ' + channelName + '!');
            }

            await postData('/interactions/toggle', { type: 'subscriptions', id: channelName, user_id: state.currentUser.id, active });

            if (isProfilePage) {
                renderProfilePage(channelName);
            } else if (window.location.hash.startsWith('#/channels')) {
                renderChannelsPage();
            } else {
                const btn = document.querySelector('.channel-info-card .btn-subscribe');
                if (btn) {
                    const subbed = state.subscriptions.includes(channelName);
                    btn.className = 'btn-subscribe ' + (subbed ? 'subscribed' : '');
                    btn.textContent = subbed ? 'Subscribed' : 'Subscribe';
                }
            }
        },

        async toggleFriend(channelName) {
            if (!state.currentUser) {
                showToast('Please login first to add friends.');
                openModal('modal-login');
                return;
            }
            const idx = state.friends.indexOf(channelName);
            const active = idx === -1;

            if (!active) {
                state.friends.splice(idx, 1);
                showToast('Removed ' + channelName + ' from friends list.');
            } else {
                state.friends.push(channelName);
                showToast('Added ' + channelName + ' as a friend!');
            }

            await postData('/interactions/toggle', { type: 'friends', id: channelName, user_id: state.currentUser.id, active });
            renderProfilePage(channelName);
        },

        messageUser(channelName) {
            if (!state.currentUser) {
                showToast('Please login to send messages.');
                openModal('modal-login');
                return;
            }
            const chatWidget = document.getElementById('chat-widget');
            if (chatWidget) {
                document.getElementById('chat-name').textContent = channelName;
                document.getElementById('chat-avatar').textContent = channelName.charAt(0);
                document.getElementById('chat-messages').innerHTML = `
                    <div class="chat-message received">Hi there! Thanks for reaching out to ${channelName}. How can I help you today?</div>
                `;
                chatWidget.classList.add('active');
            }
        },

        aiAsk(query) {
            const aiInput = document.getElementById('ai-input');
            if (aiInput) {
                aiInput.value = query;
                document.getElementById('ai-send').click();
            }
        },

        playVideo(id) {
            const placeholder = document.getElementById('video-placeholder-' + id);
            const container = document.getElementById('active-video-container-' + id);
            if (placeholder && container) {
                placeholder.style.display = 'none';
                container.style.display = 'flex';
                
                this.togglePlayPause(id);
            }
        },

        togglePlayPause(id) {
            const videoEl = document.getElementById(`html5-video-${id}`);
            const centerBtn = document.getElementById(`video-center-btn-${id}`);
            const playBtn = document.querySelector(`#video-controls-${id} .play-btn i`);
            
            if (videoEl) {
                if (videoEl.paused) {
                    videoEl.play();
                    if (playBtn) { playBtn.classList.replace('fa-play', 'fa-pause'); }
                } else {
                    videoEl.pause();
                    if (playBtn) { playBtn.classList.replace('fa-pause', 'fa-play'); }
                }
            } else {
                // Simulated player
                if (window.vstvIsPlaying) {
                    clearInterval(window.vstvPlayInterval);
                    window.vstvIsPlaying = false;
                    if (centerBtn) centerBtn.innerHTML = '<i class="fas fa-play"></i>';
                    if (playBtn) { playBtn.classList.replace('fa-pause', 'fa-play'); }
                } else {
                    window.vstvIsPlaying = true;
                    if (centerBtn) centerBtn.innerHTML = '<i class="fas fa-pause"></i>';
                    if (playBtn) { playBtn.classList.replace('fa-play', 'fa-pause'); }
                    
                    const bar = document.getElementById(`progress-bar-${id}`);
                    const timeDisp = document.getElementById(`time-display-${id}`);
                    let progress = parseFloat(bar?.style.width) || 0;
                    
                    window.vstvPlayInterval = setInterval(() => {
                        progress += 0.2;
                        if (bar) bar.style.width = progress + '%';
                        if (timeDisp) {
                            const totalSec = 934; 
                            const currentSec = Math.floor((progress / 100) * totalSec);
                            const m = Math.floor(currentSec / 60);
                            const s = currentSec % 60;
                            timeDisp.textContent = `${m}:${s < 10 ? '0' : ''}${s} / 15:34`;
                        }
                        if (progress >= 100) {
                            clearInterval(window.vstvPlayInterval);
                            window.vstvIsPlaying = false;
                            if (centerBtn) centerBtn.innerHTML = '<i class="fas fa-play"></i>';
                        }
                    }, 1000);
                }
                if (centerBtn) {
                    centerBtn.classList.add('visible');
                    setTimeout(() => centerBtn.classList.remove('visible'), 800);
                }
            }
        },

        handleVideoClick(e, id) {
            if (e.target.closest('.video-controls-bottom')) return;
            this.togglePlayPause(id);
        },

        handleVideoDoubleClick(e, id) {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const videoEl = document.getElementById(`html5-video-${id}`);
            const isRight = x > rect.width / 2;
            
            if (videoEl) {
                videoEl.currentTime += isRight ? 10 : -10;
            } else {
                const bar = document.getElementById(`progress-bar-${id}`);
                let progress = parseFloat(bar?.style.width) || 0;
                progress = Math.max(0, Math.min(100, progress + (isRight ? 2 : -2)));
                if (bar) bar.style.width = progress + '%';
            }
            
            // Show skip indicator animation
            const indicator = document.getElementById(isRight ? `skip-right-${id}` : `skip-left-${id}`);
            if (indicator) {
                indicator.classList.add('active');
                setTimeout(() => indicator.classList.remove('active'), 600);
            }
        },

        toggleSettingsMenu(id) {
            const menu = document.getElementById(`settings-dropup-${id}`);
            if (menu) menu.classList.toggle('active');
        },

        setPlaybackSpeed(speed, id) {
            const videoEl = document.getElementById(`html5-video-${id}`);
            if (videoEl) {
                videoEl.playbackRate = speed;
                showToast(`Speed: ${speed}x`);
            }
            this.toggleSettingsMenu(id);
        },

        toggleSettings(id) {
            this.toggleSettingsMenu(id);
        },

        changeVolume(val, id) {
            const videoEl = document.getElementById(`html5-video-${id}`);
            if (videoEl) { videoEl.volume = val / 100; }
            const volIcon = document.querySelector(`#video-controls-${id} .volume-btn i`);
            const volPct = document.getElementById(`volume-percent-${id}`);
            
            if (volPct) volPct.textContent = `${val}%`;
            
            if (volIcon) {
                if (val == 0) volIcon.className = 'fas fa-volume-mute';
                else if (val < 50) volIcon.className = 'fas fa-volume-down';
                else volIcon.className = 'fas fa-volume-up';
            }
        },

        toggleFullscreen(containerId) {
            const elem = document.getElementById(containerId);
            if (!document.fullscreenElement) {
                if (elem.requestFullscreen) elem.requestFullscreen();
                else if (elem.webkitRequestFullscreen) elem.webkitRequestFullscreen();
                else if (elem.msRequestFullscreen) elem.msRequestFullscreen();
            } else {
                if (document.exitFullscreen) document.exitFullscreen();
            }
        },

        seekVideo(e, id) {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = ((e.clientX - rect.left) / rect.width) * 100;
            const videoEl = document.getElementById(`html5-video-${id}`);
            if (videoEl) {
                videoEl.currentTime = (pct / 100) * videoEl.duration;
            } else {
                const bar = document.getElementById(`progress-bar-${id}`);
                if (bar) bar.style.width = pct + '%';
            }
        },

        toggleSettings(id) {
            showToast('Settings: 1080p, Speed 1.0x');
        },

        goBack() {
            // Navigate back to the page the user came from
            if (lastNonVideoHash && lastNonVideoHash !== window.location.hash) {
                window.location.hash = lastNonVideoHash;
            } else {
                window.location.hash = '#/';
            }
        },

        async toggleFavorite(id) {
            if (!state.currentUser) {
                showToast('Please login to save favorites.');
                openModal('modal-login');
                return;
            }
            const idx = state.favorites.indexOf(id);
            const active = idx === -1;

            if (!active) {
                state.favorites.splice(idx, 1);
                showToast('Removed from favorites');
            } else {
                state.favorites.push(id);
                showToast('Added to favorites');
            }
            await postData('/interactions/toggle', { type: 'favorites', id: id, user_id: state.currentUser.id, active });
        },

        async toggleWatchLater(id) {
            if (!state.currentUser) {
                showToast('Please login to use Watch Later.');
                openModal('modal-login');
                return;
            }
            const idx = state.watchLater.indexOf(id);
            const active = idx === -1;

            if (!active) {
                state.watchLater.splice(idx, 1);
                showToast('Removed from Watch Later');
            } else {
                state.watchLater.push(id);
                showToast('Added to Watch Later');
            }
            await postData('/interactions/toggle', { type: 'watch_later', id: id, user_id: state.currentUser.id, active });

            // Re-render current page if it's the watch later page
            if (state.currentPage === 'watch-later') {
                renderWatchLaterPage();
            } else {
                // For other pages, we can just update the icon if needed, 
                // but since we're using event.stopPropagation and direct DOM manipulation is hard with the current renderer, 
                // we'll just let the toast handle it for now or re-render if it's easy.
                // For better UX, we'll try to find the button and toggle a class.
                const cards = document.querySelectorAll(`.video-card[data-video-id="${id}"]`);
                cards.forEach(card => {
                    const btn = card.querySelector('.video-action-btn[title="Watch later"]');
                    if (btn) {
                        btn.classList.toggle('active', active);
                        const icon = btn.querySelector('i');
                        if (icon) icon.style.color = active ? 'var(--primary)' : '';
                    }
                });
            }
        },

        async likeVideo(id, isDetailPage) {
            if (!state.currentUser) {
                showToast('Please login to like videos.');
                openModal('modal-login');
                return;
            }
            if (state.likes[id] > 0) {
                delete state.likes[id];
                showToast('Like removed');
                await postData('/interactions/toggle', { type: 'likes', id: id, user_id: state.currentUser.id, active: false });
            } else {
                state.likes[id] = 1;
                await postData('/interactions/toggle', { type: 'likes', id: id, user_id: state.currentUser.id, active: true });
                if (state.dislikes[id] < 0) {
                    delete state.dislikes[id];
                    await postData('/interactions/toggle', { type: 'dislikes', id: id, user_id: state.currentUser.id, active: false });
                }
                showToast('Liked!');
            }

            if (isDetailPage) {
                renderVideoPage(id);
            } else {
                router();
            }
        },

        async dislikeVideo(id, isDetailPage) {
            if (!state.currentUser) {
                showToast('Please login to dislike videos.');
                openModal('modal-login');
                return;
            }
            if (state.dislikes[id] < 0) {
                delete state.dislikes[id];
                showToast('Dislike removed');
                await postData('/interactions/toggle', { type: 'dislikes', id: id, user_id: state.currentUser.id, active: false });
            } else {
                state.dislikes[id] = -1;
                await postData('/interactions/toggle', { type: 'dislikes', id: id, user_id: state.currentUser.id, active: true });
                if (state.likes[id] > 0) {
                    delete state.likes[id];
                    await postData('/interactions/toggle', { type: 'likes', id: id, user_id: state.currentUser.id, active: false });
                }
                showToast('Disliked');
            }

            if (isDetailPage) {
                renderVideoPage(id);
            } else {
                router();
            }
        },

        async postComment(videoId) {
            if (!state.currentUser) {
                showToast('Please login to comment.');
                openModal('modal-login');
                return;
            }
            const input = document.getElementById('main-comment-input');
            if (!input) return;
            const text = input.value.trim();
            if (!text) { showToast('Please write a comment first'); return; }

            await postData('/comments', {
                video_id: videoId,
                text: text,
                author: state.currentUser.name,
                time: 'Just now'
            });

            showToast('Comment posted!');
            renderVideoPage(videoId);
        },

        async deleteComment(videoId, commentId) {
            if (!confirm('Are you sure you want to delete this comment?')) return;
            
            try {
                const resp = await fetch(`${API_BASE}/comments/${commentId}`, { method: 'DELETE' });
                const result = await resp.json();
                
                if (result.success) {
                    showToast('Comment deleted');
                    renderVideoPage(videoId);
                } else {
                    showToast('Error deleting comment');
                }
            } catch (e) {
                console.error('Delete comment error:', e);
                showToast('Failed to delete comment');
            }
        },

        toggleCommentLike(key, btnEl) {
            if (!btnEl) return;
            const countEl = btnEl.querySelector('span');
            
            if (state.commentLikes[key]) {
                delete state.commentLikes[key];
                btnEl.classList.remove('active');
                if (countEl) countEl.textContent = Math.max(0, parseInt(countEl.textContent || 0) - 1);
            } else {
                state.commentLikes[key] = 1;
                btnEl.classList.add('active');
                if (countEl) countEl.textContent = parseInt(countEl.textContent || 0) + 1;
                
                // Remove dislike if present
                if (state.commentDislikes[key]) {
                    delete state.commentDislikes[key];
                    const parent = btnEl.parentElement;
                    if (parent) {
                        const dislikeBtn = parent.querySelector('.comment-action-btn:nth-child(2)');
                        if (dislikeBtn) dislikeBtn.classList.remove('active');
                    }
                }
            }
            localStorage.setItem('vstv_comment_likes', JSON.stringify(state.commentLikes));
            localStorage.setItem('vstv_comment_dislikes', JSON.stringify(state.commentDislikes));
        },

        toggleCommentDislike(key, btnEl) {
            if (!btnEl) return;
            if (state.commentDislikes[key]) {
                delete state.commentDislikes[key];
                btnEl.classList.remove('active');
            } else {
                state.commentDislikes[key] = 1;
                btnEl.classList.add('active');
                // Remove like if present
                if (state.commentLikes[key]) {
                    delete state.commentLikes[key];
                    const parent = btnEl.parentElement;
                    if (parent) {
                        const likeBtn = parent.querySelector('.comment-action-btn:nth-child(1)');
                        if (likeBtn) {
                            likeBtn.classList.remove('active');
                            const countEl = likeBtn.querySelector('span');
                            if (countEl) countEl.textContent = Math.max(0, parseInt(countEl.textContent || 0) - 1);
                        }
                    }
                }
            }
            localStorage.setItem('vstv_comment_likes', JSON.stringify(state.commentLikes));
            localStorage.setItem('vstv_comment_dislikes', JSON.stringify(state.commentDislikes));
        },

        showReplyBox(videoId, commentIdx) {
            const container = document.getElementById('reply-box-' + commentIdx);
            if (!container) return;
            // Toggle: if already open, close it
            if (container.innerHTML.trim()) {
                container.innerHTML = '';
                return;
            }
            container.innerHTML = `
                <div class="comment-input-wrapper reply-input-wrapper">
                    <textarea class="comment-input reply-input" id="reply-input-${commentIdx}" placeholder="Write a reply..." rows="1"></textarea>
                    <button class="comment-send-btn" onclick="window.VStv.postReply(${videoId}, ${commentIdx})" title="Send reply"><i class="fas fa-paper-plane"></i></button>
                </div>
            `;
            document.getElementById('reply-input-' + commentIdx).focus();
        },

        async postReply(videoId, parentId) {
            if (!state.currentUser) {
                showToast('Please login to reply.');
                openModal('modal-login');
                return;
            }
            const input = document.getElementById('reply-input-' + parentId);
            if (!input) return;
            const text = input.value.trim();
            if (!text) { showToast('Please write a reply first'); return; }

            await postData('/comments', {
                video_id: videoId,
                text: text,
                author: state.currentUser.name,
                time: 'Just now',
                parent_id: parentId
            });

            showToast('Reply posted!');
            renderVideoPage(videoId);
        },

        logout() {
            state.currentUser = null;
            localStorage.removeItem('vstv_user');
            showToast('You have been signed out.');
            renderHeaderAuth();
        },

        sortVideos(type) {
            state.currentVideoPage = 1;
            renderHomePage(type);
        },

        filterCategory(cat) {
            if (cat) {
                window.location.hash = '#/search/' + encodeURIComponent(cat);
            }
        },

        filterByCategory(cat) {
            window.location.hash = '#/search/' + encodeURIComponent(cat);
        },

        filterByChannel(ch) {
            window.location.hash = '#/search/' + encodeURIComponent(ch);
        },

        changePage(page) {
            const totalPages = Math.ceil(state.allVideos.length / state.videosPerPage);
            if (page < 1 || page > totalPages) return;
            state.currentVideoPage = page;
            renderHomePage(state.currentPage === 'newest' ? 'newest' : state.currentPage === 'popular' ? 'popular' : 'trending');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        },

        searchFor(q) {
            searchInput.value = q;
            window.location.hash = '#/search/' + encodeURIComponent(q);
        },

        showToast(msg) {
            showToast(msg);
        },

        initRealTimeSync() {
            if (this.eventSource) this.eventSource.close();
            this.eventSource = new EventSource(`${API_BASE}/realtime`);
            this.eventSource.onmessage = (event) => {
                const payload = JSON.parse(event.data);
                this.handleRealTimeUpdate(payload);
            };
            this.eventSource.onerror = (err) => {
                setTimeout(() => this.initRealTimeSync(), 5000);
            };
        },

        handleRealTimeUpdate(payload) {
            const { type, data } = payload;
            switch (type) {
                case 'new_comment':
                    if (state.currentPage === 'video' && state.currentVideo && state.currentVideo.id == data.video_id) {
                        this.refreshComments(data.video_id);
                    }
                    break;
                case 'delete_comment':
                    const commentEl = document.getElementById(`comment-${data.id}`);
                    if (commentEl) commentEl.remove();
                    break;
            }
        },

        async refreshComments(videoId) {
            try {
                const resp = await fetch(`${API_BASE}/comments/${videoId}`);
                const comments = await resp.json();
                renderComments(comments, videoId);
            } catch (e) {}
        }
    };

    // Mobile menu
    const mobileToggle = document.getElementById('mobile-menu-toggle');
    const mainNav = document.getElementById('main-nav');
    if (mobileToggle) {
        mobileToggle.addEventListener('click', () => {
            mainNav.classList.toggle('mobile-open');
            const icon = mobileToggle.querySelector('i');
            icon.classList.toggle('fa-bars');
            icon.classList.toggle('fa-times');
        });
    }



    // Theme toggle initialization
    const storedTheme = localStorage.getItem('vstv_theme');
    const themeBtn = document.getElementById('btn-theme-toggle');
    const themeIcon = themeBtn ? themeBtn.querySelector('i') : null;

    if (storedTheme === 'light') {
        document.body.classList.add('light-theme');
        if (themeIcon) {
            themeIcon.classList.replace('fa-moon', 'fa-sun');
        }
    }

    // Get verified
    document.getElementById('nav-get-verified').addEventListener('click', e => {
        e.preventDefault();
        openModal('modal-verify');
    });

    // ===== CHAT WIDGET =====
    const chatWidget = document.getElementById('chat-widget');
    const chatClose = document.getElementById('chat-close');
    const chatInput = document.getElementById('chat-input');
    const chatSend = document.getElementById('chat-send');
    const chatMessages = document.getElementById('chat-messages');

    if (chatClose) chatClose.addEventListener('click', () => chatWidget.classList.remove('active'));

    function sendChatMessage() {
        if (!chatInput) return;
        const text = chatInput.value.trim();
        if (!text) return;
        chatMessages.innerHTML += `<div class="chat-message sent">${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`;
        chatInput.value = '';
        chatMessages.scrollTop = chatMessages.scrollHeight;

        // Simulate reply
        setTimeout(() => {
            chatMessages.innerHTML += `<div class="chat-message received">Thanks for your message! We'll get back to you soon.</div>`;
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }, 1500);
    }

    if (chatSend) chatSend.addEventListener('click', sendChatMessage);
    if (chatInput) chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendChatMessage();
    });

    // ===== NAV MORE TOGGLE (Removed in favor of Filter Bar) =====

    document.addEventListener('click', (e) => {
        const wrapper = document.querySelector('.nav-more-wrapper');
        if (wrapper && !wrapper.contains(e.target)) {
            wrapper.classList.remove('active');
        }
    });

    // ===== FOOTER EXPLORE SCROLL =====
    document.querySelectorAll('.footer-col a').forEach(link => {
        link.addEventListener('click', () => {
            window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        });
    });

    // ===== INIT =====
    // Add CSS for dropdown dynamically to keep styles modular
    const style = document.createElement('style');
    style.textContent = `
        .user-profile-menu .dropdown-menu.active {
            display: block !important;
        }
        .dropdown-item:hover {
            background-color: var(--primary-dim);
            color: var(--primary) !important;
        }
    `;
    document.head.appendChild(style);



    async function init() {
        const cats = await fetchData('/categories');
        const chans = await fetchData('/channels');
        const vids = await fetchData('/videos');

        if (cats) {
            CATEGORIES = cats;
            populateUploadCategories();
            populateVerifyCategories();
        }
        if (chans) CHANNELS = chans;
        if (vids) {
            ALL_VIDEOS = vids;
            state.allVideos = vids;
            renderHomePage('trending');
        }

        if (state.currentUser) {
            await syncInteractions();
            renderHeaderAuth();
            loadAiHistory();
        }
        renderSidebar();
        router();
    }

    // Profile Editing
    document.addEventListener('click', e => {
        if (e.target.closest('#btn-edit-profile-trigger')) {
            const user = state.currentUser;
            document.getElementById('edit-username').value = user.name;
            document.getElementById('edit-avatar').value = user.avatar || '';
            document.getElementById('edit-bio').value = user.bio || '';
            openModal('modal-edit-profile');
        }
    });

    document.getElementById('modal-edit-profile-close').addEventListener('click', () => closeModal('modal-edit-profile'));

    document.getElementById('edit-profile-form').addEventListener('submit', async e => {
        e.preventDefault();
        const name = document.getElementById('edit-username').value;
        const avatar = document.getElementById('edit-avatar').value;
        const bio = document.getElementById('edit-bio').value;

        const result = await postData('/user/update', { userId: state.currentUser.id, name, avatar, bio });
        if (result && result.success) {
            state.currentUser = { ...state.currentUser, name, avatar, bio };
            localStorage.setItem('vstv_user', JSON.stringify(state.currentUser));
            showToast('Profile updated successfully!');
            closeModal('modal-edit-profile');
            renderHeaderAuth();
            renderProfilePage(name);
        } else {
            showToast('Failed to update profile.');
        }
    });

    // ===== VERIFICATION FORM =====
    const verifyForm = document.getElementById('verify-form');
    if (verifyForm) {
        verifyForm.addEventListener('submit', async e => {
            e.preventDefault();
            if (!state.currentUser) {
                showToast('You must be logged in to apply for verification.');
                return;
            }

            const btn = verifyForm.querySelector('button[type="submit"]');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';

            const payload = {
                user_id: state.currentUser.id,
                channel_name: document.getElementById('verify-channel').value,
                category: document.getElementById('verify-category').value,
                subscribers: parseInt(document.getElementById('verify-subscribers').value),
                reason: document.getElementById('verify-reason').value,
                links: document.getElementById('verify-links').value
            };

            const result = await postData('/verify', payload);
            if (result && result.success) {
                showToast('Verification request submitted successfully!');
                verifyForm.reset();
                closeModal('modal-verify');
            } else {
                showToast('Failed to submit request. Please try again.');
            }
            btn.disabled = false;
            btn.innerHTML = originalText;
        });
    }

    // ===== AI ASSISTANT =====
    const aiFab = document.getElementById('ai-fab');
    const aiAssistant = document.getElementById('ai-assistant');
    const aiClose = document.getElementById('ai-close');
    const aiSend = document.getElementById('ai-send');
    const aiInput = document.getElementById('ai-input');
    const aiMessages = document.getElementById('ai-messages');

    if (aiFab) {
        aiFab.addEventListener('click', () => {
            aiAssistant.classList.toggle('active');
            if (aiAssistant.classList.contains('active') && state.aiHistory.length === 0) {
                loadAiHistory();
            }
        });
    }
    if (aiClose) {
        aiClose.addEventListener('click', () => aiAssistant.classList.remove('active'));
    }

    async function loadAiHistory() {
        if (!state.currentUser) return;
        const history = await fetchData(`/ai/history/${state.currentUser.id}`);
        if (history) {
            state.aiHistory = history;
            // Clear current view and re-render history
            aiMessages.innerHTML = '';
            history.forEach(m => {
                const msgDiv = document.createElement('div');
                msgDiv.className = `ai-message ${m.role === 'user' ? 'user' : 'bot'}`;
                msgDiv.innerHTML = `
                    <div class="ai-msg-avatar"><i class="fas fa-${m.role === 'user' ? 'user' : 'robot'}"></i></div>
                    <div class="ai-msg-content">${m.content}</div>
                `;
                aiMessages.appendChild(msgDiv);
            });
            aiMessages.scrollTop = aiMessages.scrollHeight;
        }
    }

    function addAiMessage(text, isUser = false) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `ai-message ${isUser ? 'user' : 'bot'}`;
        msgDiv.innerHTML = `
            <div class="ai-msg-avatar"><i class="fas fa-${isUser ? 'user' : 'robot'}"></i></div>
            <div class="ai-msg-content">${text}</div>
        `;
        aiMessages.appendChild(msgDiv);
        aiMessages.scrollTop = aiMessages.scrollHeight;

        const role = isUser ? 'user' : 'bot';
        state.aiHistory.push({ role, content: text });

        // Save to backend
        postData('/ai/save', {
            user_id: state.currentUser ? state.currentUser.id : 'guest',
            role,
            content: text
        });
    }

    async function handleAiInput() {
        const text = aiInput.value.trim();
        if (!text) return;

        aiInput.value = '';
        addAiMessage(text, true);

        // Simulated AI response
        const typingDiv = document.createElement('div');
        typingDiv.className = 'ai-message bot';
        typingDiv.innerHTML = `
            <div class="ai-msg-avatar"><i class="fas fa-robot"></i></div>
            <div class="ai-msg-content"><div class="ai-typing"><span></span><span></span><span></span></div></div>
        `;
        aiMessages.appendChild(typingDiv);
        aiMessages.scrollTop = aiMessages.scrollHeight;

        setTimeout(() => {
            typingDiv.remove();
            let response = "I'm still learning! You can ask me about trending videos, how to upload, or for a recap of our chat.";
            const lowText = text.toLowerCase();

            // SENSE SENTIMENT
            const positive = ['good', 'great', 'awesome', 'love', 'happy', 'cool', 'amazing'];
            const negative = ['bad', 'sad', 'hate', 'boring', 'slow', 'error'];

            // ADVANCED MATCHING
            if (lowText.match(/recap|review|past|history|summarize/)) {
                const userMsgs = state.aiHistory.filter(m => m.role === 'user');
                if (userMsgs.length <= 1) {
                    response = "We're just getting started! Once we talk more, I can summarize our main topics here.";
                } else {
                    const topics = [...new Set(userMsgs.slice(-8, -1).map(m => {
                        if (m.content.toLowerCase().includes('video')) return 'videos';
                        if (m.content.toLowerCase().includes('upload')) return 'uploading';
                        if (m.content.toLowerCase().includes('verify')) return 'verification';
                        return 'site navigation';
                    }))].join(' and ');
                    response = `Based on our chat, it looks like we've been focused on <b>${topics}</b>. How else can I assist you with these?`;
                }
            } else if (lowText.match(/search|find|show me/)) {
                const query = text.replace(/search for|find|show me videos about|show me/gi, '').trim();
                response = `Searching for <b>"${query}"</b>... <a href="#/search/${encodeURIComponent(query)}" onclick="document.getElementById('ai-assistant').classList.remove('active')">View Results</a>. <br><small>Pro-tip: You can also use the search bar at the top for instant suggestions!</small>`;
            } else if (lowText.match(/trending|recommend|popular|best|what to watch/)) {
                const best = state.allVideos.sort((a, b) => b.views - a.views).slice(0, 3);
                response = `I've hand-picked some of the most popular content on VStv for you:<br>` + best.map(v => `
                    <div class="ai-video-card" onclick="window.VStv.goToVideo(${v.id}); document.getElementById('ai-assistant').classList.remove('active');">
                        <div style="font-weight:600">${v.title}</div>
                        <div style="font-size:11px;color:var(--text-muted)">${formatViews(v.views)} views • ${v.channel}</div>
                    </div>
                `).join('');
            } else if (lowText.includes('upload')) {
                response = "<b>Uploading is easy!</b> Just click the 'Upload' button next to your profile. We support MP4, WebM, and AVI up to 2GB. <br><br><i>Did you know? Verified creators get priority placement in search results!</i>";
            } else if (lowText.match(/verify|verification|check/)) {
                response = "<b>Want that checkmark?</b> Apply via your user profile menu. You'll need at least some content and a clear channel description. Our team reviews applications in real-time!";
            } else if (lowText.match(/who are you|what are you|what can you do|help/)) {
                response = "I am your <b>VStv AI Concierge</b>. I can find videos, explain features, recap our discussions, and help you navigate the platform. Try asking: <i>'What's trending?'</i> or <i>'How do I get verified?'</i>";
            } else if (lowText.match(/hello|hi|hey|greetings/)) {
                const greetings = [
                    `Hello ${state.currentUser ? state.currentUser.name : 'there'}! Ready to discover some great content?`,
                    "Greetings! How can I make your VStv experience better today?",
                    "Hey! I'm your AI assistant. What's on your mind?"
                ];
                response = greetings[Math.floor(Math.random() * greetings.length)];
            } else if (positive.some(w => lowText.includes(w))) {
                response = "That's great to hear! I'm glad you're enjoying VStv. Anything else I can help with?";
            } else if (negative.some(w => lowText.includes(w))) {
                response = "I'm sorry to hear that. We're constantly improving! If you found a bug, you can report it through our support channels.";
            } else if (lowText.match(/creator|channel|who is/)) {
                const topChannel = CHANNELS.sort((a, b) => (b.subscribers || 0) - (a.subscribers || 0))[0];
                response = `The most popular creator right now is <b>${topChannel?.name}</b> with over ${formatViews(topChannel?.subscribers || 0)} subscribers!`;
            }

            addAiMessage(response);
        }, 1200);
    }

    if (aiSend) aiSend.addEventListener('click', handleAiInput);
    if (aiInput) aiInput.addEventListener('keypress', e => { if (e.key === 'Enter') handleAiInput(); });

    // Filter Logic
    const filterBtn = document.getElementById('nav-more-btn');
    const filterDropdown = document.getElementById('nav-more-dropdown');

    if (filterBtn) {
        filterBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            filterDropdown.parentElement.classList.toggle('active');
            filterBtn.classList.toggle('active');
        });
    }

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            applyFilters();
            // Close dropdown after selection
            if (filterDropdown.parentElement.classList.contains('active')) {
                filterDropdown.parentElement.classList.remove('active');
                filterBtn.classList.remove('active');
            }
        });
    });

    function applyFilters() {
        const sortBy = document.querySelector('.filter-btn.active')?.dataset.sort || 'newest';

        let filtered = [...state.allVideos];

        if (sortBy === 'most-viewed') {
            filtered.sort((a, b) => b.views - a.views);
        } else if (sortBy === 'top-rated') {
            filtered.sort((a, b) => b.rating - a.rating);
        } else {
            filtered.sort((a, b) => a.daysAgo - b.daysAgo);
        }

        state.filteredVideos = filtered;
        state.allVideos = filtered.length > 0 ? filtered : state.allVideos;
        if (state.currentPage === 'home' || state.currentPage === 'trending' || state.currentPage === 'newest') {
            renderHomePage(sortBy);
        }
    }

    window.addEventListener('hashchange', router);
    init();
    window.VStv.initRealTimeSync();

    // Verification modal close
    document.getElementById('modal-verify-close').addEventListener('click', () => closeModal('modal-verify'));
    window.addEventListener('click', (e) => { if (e.target.id === 'modal-verify') closeModal('modal-verify'); });

})();
