// main.js - Global jQuery functions and AJAX configurations

// ==========================================
// SweetAlert2 Global Toast & Confirm Helpers
// ==========================================
(function() {
    function getToastInstance() {
        if (typeof Swal === 'undefined') return null;
        return Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 3500,
            timerProgressBar: true,
            background: '#18181b',
            color: '#fafafa',
            customClass: {
                popup: 'gymflow-toast'
            },
            didOpen: (toast) => {
                toast.onmouseenter = Swal.stopTimer;
                toast.onmouseleave = Swal.resumeTimer;
            }
        });
    }

    window.showToast = function(message, type = 'success') {
        let icon = type;
        if (type === 'danger' || type === 'error') {
            icon = 'error';
        } else if (type === 'warning') {
            icon = 'warning';
        } else if (type === 'info') {
            icon = 'info';
        } else {
            icon = 'success';
        }

        if (typeof Swal !== 'undefined') {
            const Toast = getToastInstance();
            return Toast.fire({
                icon: icon,
                title: message
            });
        } else {
            console.log(`[Toast ${type}]: ${message}`);
        }
    };

    window.showConfirm = function(options) {
        if (typeof options === 'string') {
            options = { title: options };
        }
        options = options || {};
        const isDanger = options.isDanger !== false;

        if (typeof Swal !== 'undefined') {
            return Swal.fire({
                title: options.title || 'Sei sicuro?',
                text: options.text || '',
                icon: options.icon || (isDanger ? 'warning' : 'question'),
                showCancelButton: true,
                confirmButtonColor: options.confirmButtonColor || (isDanger ? '#ef4444' : '#6366f1'),
                cancelButtonColor: options.cancelButtonColor || '#3f3f46',
                confirmButtonText: options.confirmButtonText || (isDanger ? 'Sì, elimina' : 'Sì, procedi'),
                cancelButtonText: options.cancelButtonText || 'Annulla',
                reverseButtons: true,
                background: '#18181b',
                color: '#fafafa',
                customClass: {
                    popup: 'gymflow-modal'
                }
            }).then(result => Boolean(result.isConfirmed));
        } else {
            return Promise.resolve(window.confirm(options.title || 'Sei sicuro?'));
        }
    };

    // Override native window.alert to prevent blocking rendering and keep a modern UI
    window.alert = function(message) {
        window.showToast(message, 'info');
    };
})();

function getCsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

window.gfFetch = async function(url, options = {}, retried = false) {
    const opts = Object.assign({ credentials: 'same-origin' }, options);
    const headers = new Headers(opts.headers || {});
    const method = (opts.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
        const csrf = getCsrfToken();
        if (csrf && !headers.has('X-XSRF-TOKEN')) {
            headers.set('X-XSRF-TOKEN', csrf);
        }
    }
    opts.headers = headers;

    const resp = await fetch(url, opts);
    if (resp.status === 401 && !retried && !url.includes('/api/auth/refresh')) {
        const refreshResp = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'same-origin'
        });
        if (refreshResp.ok) {
            return window.gfFetch(url, options, true);
        }
        window.location.href = '/login';
    }
    return resp;
};

$(document).ready(function() {
    // 1. AJAX Setup: Send HttpOnly cookies and CSRF header automatically
    $.ajaxSetup({
        xhrFields: { withCredentials: true },
        beforeSend: function(xhr, settings) {
            const method = (settings.type || 'GET').toUpperCase();
            if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
                const csrf = getCsrfToken();
                if (csrf) {
                    xhr.setRequestHeader('X-XSRF-TOKEN', csrf);
                }
            }
        }
    });

    // Gym switcher handler
    $(document).on('change', '#gym-switcher', function() {
        const targetGymId = $(this).val();
        if (!targetGymId) return;
        $.ajax({
            url: `/api/auth/switch-gym/${targetGymId}`,
            type: 'POST',
            success: function(res) {
                if (window.GymFlowRealtimeClient) {
                    try { window.GymFlowRealtimeClient.deactivate(); } catch (e) {}
                }
                if (res && res.gymId) localStorage.setItem('current_gym_id', res.gymId);
                window.location.reload();
            },
            error: function() {
                window.showToast('Impossibile cambiare palestra (licenza sospesa o non valida)', 'error');
            }
        });
    });

    // Global 401 handler: attempt cookie-based token refresh before redirecting to login
    $(document).ajaxError(function(event, jqXHR, settings) {
        if (jqXHR.status === 401) {
            if (settings.url && (settings.url.includes('/api/auth/refresh') || settings.url.includes('/api/auth/login'))) {
                if (settings.url.includes('/api/auth/refresh')) {
                    _clearAuthAndRedirect();
                }
                return;
            }
            if (settings._gfRetried) {
                _clearAuthAndRedirect();
                return;
            }

            $.ajax({
                url: '/api/auth/refresh',
                type: 'POST',
                success: function(response) {
                    if (response && response.accessToken) {
                        const retrySettings = Object.assign({}, settings, { _gfRetried: true });
                        $.ajax(retrySettings);
                    } else {
                        _clearAuthAndRedirect();
                    }
                },
                error: function() {
                    _clearAuthAndRedirect();
                }
            });
        } else if (jqXHR.status === 403) {
            console.warn("Forbidden (403): Permessi insufficienti o licenza palestra sospesa.");
        }
    });

    function _clearAuthAndRedirect() {
        const gid = currentGymId() || '';
        localStorage.removeItem('user_full_name');
        localStorage.removeItem('user_role');
        localStorage.removeItem('user_permissions');
        localStorage.removeItem('current_gym_id');
        if (gid) {
            sessionStorage.removeItem(`gymflow_pin_unlocked_${gid}_dashboard`);
            sessionStorage.removeItem(`gymflow_pin_unlocked_${gid}_payments`);
            sessionStorage.removeItem(`gymflow_pin_unlocked_${gid}_settings`);
        }
        if (window.location.pathname !== '/login' && window.location.pathname !== '/suspended') {
            window.location.href = '/login';
        }
    }

    // 2. Add an utility for formatting dates
    window.formatDate = function(dateString) {
        if (!dateString) return "-";
        const date = new Date(dateString);
        return date.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    window.calculateCertificateExpiry = function(startDateStr) {
        if (!startDateStr) return '';
        const parts = startDateStr.split('-').map(Number);
        if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) return '';
        const year = parts[0] + 1;
        const month = parts[1];
        let day = parts[2];
        if (month === 2 && day === 29) {
            const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
            if (!isLeap) day = 28;
        }
        const m = String(month).padStart(2, '0');
        const d = String(day).padStart(2, '0');
        return `${year}-${m}-${d}`;
    };

    $(document).on('input change', '#certIssuedDate', function() {
        if (this.value && window.calculateCertificateExpiry) {
            $('#certExpiryDate').val(window.calculateCertificateExpiry(this.value));
        }
    });

    $(document).on('input change', '#cert-issued-date', function() {
        if (this.value && window.calculateCertificateExpiry) {
            $('#cert-expiry-date').val(window.calculateCertificateExpiry(this.value));
        }
    });

    prepareNfcAudio();
    setupNfcRealtime();
    setupPinProtection();
});

// ==========================================
// Protezione PIN per Dashboard, Incassi e Impostazioni
// ==========================================
function setupPinProtection() {
    const currentPath = window.location.pathname;
    const gymId = currentGymId() || 'default';
    let sessionKey = null;
    if (currentPath === '/' || currentPath === '/dashboard') {
        sessionKey = `gymflow_pin_unlocked_${gymId}_dashboard`;
    } else if (currentPath === '/payments' || currentPath.startsWith('/payments/')) {
        sessionKey = `gymflow_pin_unlocked_${gymId}_payments`;
    } else if (currentPath === '/settings' || currentPath.startsWith('/settings/')) {
        sessionKey = `gymflow_pin_unlocked_${gymId}_settings`;
    }

    if (!sessionKey || currentPath === '/login' || currentPath === '/suspended') {
        return;
    }

    if (sessionStorage.getItem(sessionKey) === 'true') {
        return;
    }

    // Nascondiamo il contenuto della pagina finché il PIN non è verificato
    const mainContent = $('#main-content');
    mainContent.css('visibility', 'hidden');

    $.ajax({
        url: '/api/gym/settings',
        type: 'GET',
        success: function(settings) {
            const hasPin = Boolean(settings && (settings.hasPin || settings.pinCode));
            if (!settings || !settings.pinEnabled || !hasPin) {
                // PIN non abilitato o non configurato
                mainContent.css('visibility', 'visible');
                return;
            }

            // PIN abilitato: mostriamo il modal di blocco
            const modal = $('#pin-lock-modal');
            const input = $('#pin-lock-input');
            const errorMsg = $('#pin-lock-error');
            const submitBtn = $('#pin-lock-submit-btn');
            const backBtn = $('#pin-lock-back-btn');

            if (modal.length === 0) {
                mainContent.css('visibility', 'visible');
                return;
            }

            modal.removeClass('hidden');
            if (window.lucide) lucide.createIcons();
            input.val('').focus();

            backBtn.off('click').on('click', function() {
                // Torna alla sezione Clienti (sicura) o indietro nella cronologia
                if (document.referrer && !document.referrer.includes('/payments') && !document.referrer.includes('/dashboard')) {
                    window.location.href = '/clients';
                } else {
                    window.location.href = '/clients';
                }
            });

            $('#pin-lock-form').off('submit').on('submit', function(e) {
                e.preventDefault();
                const pin = input.val().trim();
                if (!pin || pin.length !== 4) {
                    errorMsg.text('Inserisci un PIN di 4 cifre').removeClass('hidden');
                    input.focus();
                    return;
                }

                submitBtn.prop('disabled', true).html('<div class="w-3.5 h-3.5 border-2 border-surface border-t-transparent rounded-full animate-spin"></div> Verifica...');
                errorMsg.addClass('hidden');

                $.ajax({
                    url: '/api/gym/settings/verify-pin',
                    type: 'POST',
                    contentType: 'application/json',
                    data: JSON.stringify({ pin: pin }),
                    success: function(res) {
                        if (res && res.valid) {
                            sessionStorage.setItem(sessionKey, 'true');
                            modal.addClass('hidden');
                            mainContent.css('visibility', 'visible');
                            if (window.showToast) {
                                showToast('Accesso sbloccato', 'success');
                            }
                        } else {
                            errorMsg.text('PIN errato. Riprova.').removeClass('hidden');
                            input.val('').focus();
                        }
                    },
                    error: function() {
                        errorMsg.text('Errore durante la verifica del PIN.').removeClass('hidden');
                    },
                    complete: function() {
                        submitBtn.prop('disabled', false).html('<i data-lucide="key-round" class="w-3.5 h-3.5"></i> Sblocca');
                        if (window.lucide) lucide.createIcons();
                    }
                });
            });
        },
        error: function() {
            // In caso di errore nel caricare le impostazioni (es. sessione scaduta), mostriamo comunque la vista normale
            mainContent.css('visibility', 'visible');
        }
    });
}


// (JWT header is set once via $.ajaxSetup beforeSend above)

function setupNfcRealtime() {
    if (window.location.pathname === '/login' || window.location.pathname === '/suspended') {
        return;
    }

    ensureNfcUi();

    if (typeof SockJS === 'undefined' || typeof StompJs === 'undefined') {
        console.warn('SockJS/STOMP non disponibili');
        updateWsStatusBadge('offline');
        return;
    }

    const gymId = currentGymId();
    if (!gymId) {
        updateWsStatusBadge('offline');
        return;
    }

    updateWsStatusBadge('connecting');

    const client = new StompJs.Client({
        webSocketFactory: () => new SockJS('/ws'),
        reconnectDelay: 5000,
        debug: () => {}
    });

    client.onConnect = function() {
        updateWsStatusBadge('connected');
        client.subscribe(`/topic/realtime/${gymId}`, message => {
            const event = JSON.parse(message.body);
            handleRealtimeEvent(event);
        });

        client.subscribe(`/topic/accesses/${gymId}`, message => {
            const event = JSON.parse(message.body);
            showNfcToast(event);
            if (!event.userId || event.denialReason === 'NO_USER') {
                openNfcAssignModal(event.tagUid);
            }
        });

        client.subscribe(`/topic/nfc/unknown-tag/${gymId}`, message => {
            const event = JSON.parse(message.body);
            showNfcToast({
                tagUid: event.tagUid,
                deviceId: event.deviceId,
                granted: false,
                denialReason: 'TAG_UNKNOWN'
            });
            openNfcAssignModal(event.tagUid);
        });
    };

    client.onWebSocketClose = function() {
        updateWsStatusBadge('reconnecting');
    };

    client.onStompError = function() {
        updateWsStatusBadge('offline');
    };

    client.activate();
    window.GymFlowRealtimeClient = client;
}

function handleRealtimeEvent(event) {
    if (!event || !isCurrentGymEvent(event)) {
        return;
    }

    window.dispatchEvent(new CustomEvent('gymflow:realtime', { detail: event }));

    const refreshers = realtimeRefreshersFor(event);
    refreshers.forEach(fn => {
        try {
            if (typeof fn === 'function') fn(event);
        } catch (e) {
            console.debug('Refresh realtime non riuscito', e);
        }
    });
}

function realtimeRefreshersFor(event) {
    const type = event.type;
    const refreshers = new Set();

    const addRefresher = (name) => {
        if (window['GymFlow' + name]) refreshers.add(window['GymFlow' + name]);
    };

    if (type === 'ACCESS' || type === 'DASHBOARD') {
        addRefresher('RefreshDashboard');
        addRefresher('RefreshAccesses');
    }

    if (type === 'USER' || type === 'NFC' || type === 'SUBSCRIPTION') {
        addRefresher('RefreshClients');
        addRefresher('RefreshClientDetail');
        addRefresher('RefreshDashboard');
        addRefresher('RefreshPaymentClients');
    }

    if (type === 'PAYMENT') {
        addRefresher('RefreshPayments');
        addRefresher('RefreshClientDetail');
        addRefresher('RefreshDashboard');
    }

    if (type === 'SUBSCRIPTION_TYPE') {
        addRefresher('RefreshSubscriptionTypes');
        addRefresher('RefreshClientDetail');
    }

    if (type === 'SETTINGS' || type === 'EMAIL_TEMPLATE' || type === 'EXPIRATION_TEMPLATE') {
        addRefresher('RefreshSettings');
        addRefresher('RefreshEmailTemplates');
        addRefresher('RefreshExpirationTemplates');
    }

    if (type === 'RESERVATION') {
        addRefresher('RefreshReservations');
    }

    return refreshers;
}

function isCurrentGymEvent(event) {
    const gymId = currentGymId();
    return !event.gymId || !gymId || event.gymId === gymId;
}

function currentGymId() {
    const metaGymId = $('meta[name="gym-id"]').attr('content');
    if (metaGymId && metaGymId.trim()) {
        return metaGymId.trim();
    }
    return localStorage.getItem('current_gym_id') || null;
}

function ensureNfcUi() {
    if ($('#nfc-toast-container').length === 0) {
        $('body').append('<div id="nfc-toast-container" class="space-y-3" style="position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:10000;width:min(560px,calc(100vw - 32px));pointer-events:none"></div>');
    }

    if ($('#global-nfc-assign-modal').length === 0) {
        $('body').append(`
            <div id="global-nfc-assign-modal" class="modal-overlay hidden" style="z-index: 9998">
                <div class="card w-full max-w-md overflow-hidden animate-slide-up">
                    <div class="flex items-center justify-between px-6 py-4 border-b border-surface-border">
                        <h2 class="text-lg font-semibold text-foreground">Assegna Tag NFC</h2>
                        <button id="global-nfc-close" class="icon-button">
                            <i data-lucide="x" class="w-5 h-5"></i>
                        </button>
                    </div>
                    <form id="global-nfc-form" class="p-6 space-y-4">
                        <div>
                            <label class="block text-xs font-medium text-foreground-muted mb-1.5">Tag</label>
                            <input id="global-nfc-tag" readonly class="input font-mono" />
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-foreground-muted mb-1.5">Cliente</label>
                            <input id="global-nfc-user-search" type="search" autocomplete="off" class="input" placeholder="Cerca cliente per nome..." />
                            <input id="global-nfc-user" type="hidden" required />
                            <div id="global-nfc-user-results" class="mt-2 max-h-48 overflow-y-auto rounded border border-surface-border bg-surface hidden"></div>
                            <p id="global-nfc-user-selected" class="mt-2 text-xs text-foreground-muted hidden"></p>
                        </div>
                        <div class="pt-4 flex items-center justify-end gap-3">
                            <button type="button" id="global-nfc-cancel" class="btn-ghost">Annulla</button>
                            <button type="submit" id="global-nfc-submit" class="btn-primary">Assegna</button>
                        </div>
                    </form>
                </div>
            </div>
        `);

        $('#global-nfc-close, #global-nfc-cancel').on('click', function() {
            $('#global-nfc-assign-modal').addClass('hidden');
        });

        $('#global-nfc-user-search').on('input', function() {
            const query = $(this).val().trim();
            $('#global-nfc-user').val('');
            $('#global-nfc-user-selected').addClass('hidden').text('');
            if (query.length < 2) {
                $('#global-nfc-user-results').addClass('hidden').empty();
                return;
            }
            searchNfcUsers(query);
        });

        $('#global-nfc-user-results').on('click', 'button[data-user-id]', function() {
            const button = $(this);
            $('#global-nfc-user').val(button.data('user-id'));
            $('#global-nfc-user-search').val(button.data('user-name'));
            $('#global-nfc-user-selected').text('Cliente selezionato: ' + button.data('user-name')).removeClass('hidden');
            $('#global-nfc-user-results').addClass('hidden').empty();
        });

        $('#global-nfc-form').on('submit', function(e) {
            e.preventDefault();
            const tagUid = $('#global-nfc-tag').val();
            const userId = $('#global-nfc-user').val();
            if (!tagUid || !userId) return;

            $('#global-nfc-submit').prop('disabled', true).text('Assegnazione...');
            $.ajax({
                url: '/api/nfc/assign',
                type: 'POST',
                data: { tagUid: tagUid, userId: userId },
                success: function(tag) {
                    $('#global-nfc-assign-modal').addClass('hidden');
                    showNfcToast({ tagUid: tag.tagUid, userName: tag.userFullName, clientCode: tag.clientCode, granted: true, denialReason: null });
                },
                complete: function() {
                    $('#global-nfc-submit').prop('disabled', false).text('Assegna');
                }
            });
        });
    }
}

function showNfcToast(event) {
    const reason = denialText(event.denialReason);
    const title = event.granted ? 'Accesso consentito' : 'Accesso negato';
    const colorClass = event.granted ? 'border-success' : 'border-danger';
    const statusClass = event.granted ? 'text-success' : 'text-danger';
    const icon = event.granted ? 'circle-check-big' : 'circle-x';
    const accent = event.granted ? 'rgba(34,197,94,.14)' : 'rgba(239,68,68,.14)';
    const tagValue = event.clientCode && String(event.tagUid) === String(event.clientCode) ? 'ID #' + event.clientCode : (event.tagUid ? 'NFC ' + event.tagUid : '-');
    const nameValue = event.clientCode && event.userName ? '#' + event.clientCode + ' - ' + event.userName : (event.userName || 'Tag non assegnato');
    const tag = escapeNfcText(tagValue);
    const name = escapeNfcText(nameValue);
    const reasonLabel = escapeNfcText(reason);

    let packageInfoHtml = '';
    if (event.granted && event.remainingEntries !== null && event.remainingEntries !== undefined) {
        const pkgName = escapeNfcText(event.packageName || 'Pacchetto');
        if (event.remainingEntries === 0) {
            packageInfoHtml = `<p class="text-amber-400 font-bold mt-1" style="font-size:13px">${pkgName}: Ultimo ingresso utilizzato (0 rimasti)</p>`;
        } else {
            packageInfoHtml = `<p class="text-accent font-semibold mt-1" style="font-size:13px">${pkgName}: ${event.remainingEntries} ingressi rimanenti</p>`;
        }
    }

    const toast = $(`
        <div class="nfc-access-popup bg-surface border-l-4 ${colorClass} rounded-xl px-5 py-5"
             style="pointer-events:auto;opacity:0;transform:translateY(-18px) scale(.97);transition:opacity .18s cubic-bezier(0.2,0,0,1),transform .18s cubic-bezier(0.2,0,0,1);box-shadow:0 0 0 1px rgba(255,255,255,.1),0 18px 50px rgba(0,0,0,.35)">
            <div class="flex items-center gap-4">
                <div class="${statusClass} shrink-0 flex items-center justify-center rounded-full" style="width:56px;height:56px;background:${accent}">
                    <i data-lucide="${icon}" style="width:32px;height:32px"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <p class="${statusClass} font-bold uppercase tracking-wide text-balance" style="font-size:20px;line-height:1.2">${title}</p>
                    <p class="text-foreground font-semibold truncate mt-1" style="font-size:16px">${name}</p>
                    ${packageInfoHtml}
                    <p class="text-foreground-muted font-mono mt-1" style="font-size:13px">${tag}${event.granted ? '' : ' - ' + reasonLabel}</p>
                </div>
                <button type="button" class="nfc-popup-close icon-button" aria-label="Chiudi avviso">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
        </div>
    `);

    const container = $('#nfc-toast-container');
    container.prepend(toast);
    container.children().slice(3).remove();
    if (window.lucide) lucide.createIcons();

    toast.find('.nfc-popup-close').on('click', () => dismissNfcToast(toast));

    // Popup e suono partono nello stesso frame visivo.
    window.requestAnimationFrame(() => {
        toast.css({ opacity: 1, transform: 'translateY(0) scale(1)' });
        playNfcSound(event.granted);
    });

    const timeout = window.setTimeout(() => dismissNfcToast(toast), 6000);
    toast.data('dismiss-timeout', timeout);
}

function dismissNfcToast(toast) {
    if (!toast || !toast.length || !toast.closest('body').length) return;
    window.clearTimeout(toast.data('dismiss-timeout'));
    toast.css({ opacity: 0, transform: 'translateY(-12px) scale(.98)' });
    window.setTimeout(() => toast.remove(), 160);
}

function escapeNfcText(value) {
    return $('<div>').text(value == null ? '' : String(value)).html();
}

function openNfcAssignModal(tagUid) {
    if (!tagUid) return;
    $('#global-nfc-tag').val(tagUid);
    $('#global-nfc-user').val('');
    $('#global-nfc-user-search').val('').focus();
    $('#global-nfc-user-selected').addClass('hidden').text('');
    $('#global-nfc-user-results').addClass('hidden').empty();
    $('#global-nfc-assign-modal').removeClass('hidden');
}

function searchNfcUsers(query) {
    $.ajax({
        url: '/api/users',
        type: 'GET',
        data: { search: query, withoutNfc: true, size: 10, sort: 'lastName,asc' },
        success: function(data) {
            const users = (data.content || []).filter(user => !user.nfcTagUid);
            const results = $('#global-nfc-user-results').empty();
            if (users.length === 0) {
                results.append('<p class="px-3 py-2 text-sm text-foreground-muted">Nessun cliente trovato (o ha già un tag)</p>').removeClass('hidden');
                return;
            }
            users.forEach(user => {
                const name = escapeNfcText(user.fullName || 'Cliente');
                const email = user.email ? ' · ' + escapeNfcText(user.email) : '';
                results.append(`<button type="button" class="block w-full px-3 py-2 text-left text-sm hover:bg-surface-hover" data-user-id="${user.id}" data-user-name="${name}">#${escapeNfcText(user.clientCode || '-')} - ${name}${email}</button>`);
            });
            results.removeClass('hidden');
        },
        error: function() {
            $('#global-nfc-user-results').empty().append('<p class="px-3 py-2 text-sm text-danger">Impossibile cercare i clienti</p>').removeClass('hidden');
        }
    });
}

function denialText(reason) {
    const labels = {
        TAG_UNKNOWN: 'Tag sconosciuto',
        NO_USER: 'Tag non assegnato',
        USER_INACTIVE: 'Utente inattivo',
        NO_ACTIVE_SUBSCRIPTION: 'Abbonamento assente',
        NO_ACTIVE_INSURANCE: 'Quota Associativa assente',
        CERT_EXPIRED: 'Certificato scaduto',
        CERT_MISSING: 'Certificato assente',
        PACKAGE_ENTRIES_EXHAUSTED: 'Ingressi pacchetto esauriti'
    };
    return labels[reason] || reason || 'Negato';
}

function prepareNfcAudio() {
    const unlock = function() {
        const ctx = getNfcAudioContext();
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    };
    document.addEventListener('pointerdown', unlock, { once: true, passive: true });
    document.addEventListener('keydown', unlock, { once: true });
}

function getNfcAudioContext() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    if (!window.GymFlowNfcAudioContext || window.GymFlowNfcAudioContext.state === 'closed') {
        window.GymFlowNfcAudioContext = new AudioContext();
    }
    return window.GymFlowNfcAudioContext;
}

function playNfcSound(granted) {
    try {
        const ctx = getNfcAudioContext();
        if (!ctx) return;

        const schedule = function() {
            const start = ctx.currentTime + 0.01;
            const master = ctx.createGain();
            const compressor = ctx.createDynamicsCompressor();
            master.gain.setValueAtTime(granted ? 0.75 : 0.62, start);
            compressor.threshold.value = -12;
            compressor.knee.value = 16;
            compressor.ratio.value = 8;
            master.connect(compressor);
            compressor.connect(ctx.destination);

            if (granted) {
                // Due note chiare e ravvicinate: conferma positiva ben riconoscibile.
                [[880, 0], [1320, 0.16]].forEach(([frequency, offset]) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const noteStart = start + offset;
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(frequency, noteStart);
                    gain.gain.setValueAtTime(0.001, noteStart);
                    gain.gain.exponentialRampToValueAtTime(0.9, noteStart + 0.018);
                    gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.34);
                    osc.connect(gain);
                    gain.connect(master);
                    osc.start(noteStart);
                    osc.stop(noteStart + 0.36);
                });
            } else {
                // Tre impulsi bassi: accesso negato più urgente e distinto.
                [0, 0.22, 0.44].forEach(offset => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const pulseStart = start + offset;
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(260, pulseStart);
                    osc.frequency.linearRampToValueAtTime(190, pulseStart + 0.16);
                    gain.gain.setValueAtTime(0.001, pulseStart);
                    gain.gain.linearRampToValueAtTime(0.72, pulseStart + 0.012);
                    gain.gain.exponentialRampToValueAtTime(0.001, pulseStart + 0.18);
                    osc.connect(gain);
                    gain.connect(master);
                    osc.start(pulseStart);
                    osc.stop(pulseStart + 0.19);
                });
            }
        };

        if (ctx.state === 'suspended') {
            ctx.resume().then(schedule).catch(() => {});
        } else {
            schedule();
        }
    } catch (e) {
        console.debug('Audio NFC non disponibile', e);
    }
}

function updateWsStatusBadge(status) {
    const dot = $('#ws-status-dot');
    const label = $('#ws-status-label');
    if (!dot.length || !label.length) return;

    dot.removeClass('bg-emerald-500 bg-amber-400 bg-rose-500 animate-pulse');
    if (status === 'connected') {
        dot.addClass('bg-emerald-500');
        label.text('Live');
    } else if (status === 'reconnecting' || status === 'connecting') {
        dot.addClass('bg-amber-400 animate-pulse');
        label.text(status === 'connecting' ? 'Connessione...' : 'Riconnessione...');
    } else {
        dot.addClass('bg-rose-500');
        label.text('Offline');
    }
}

function gfEscapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function initCommandPalette() {
    const modal = $('#command-palette-modal');
    const input = $('#command-palette-input');
    const results = $('#command-palette-results');
    if (!modal.length || !input.length || !results.length) return;

    const navCommands = [
        { label: 'Dashboard', hint: 'Panoramica generale', url: '/', icon: 'layout-dashboard', perm: 'DASHBOARD_READ' },
        { label: 'Clienti', hint: 'Elenco iscritti e tessere', url: '/clients', icon: 'users', perm: 'USER_READ' },
        { label: 'Nuovo Cliente', hint: 'Registra un nuovo iscritto', url: '/clients/new', icon: 'user-plus', perm: 'USER_WRITE' },
        { label: 'Accessi & Tornelli', hint: 'Log transiti e bridge NFC', url: '/accesses', icon: 'door-open', perm: 'ACCESS_READ' },
        { label: 'Corsi', hint: 'Gestione corsi e orari', url: '/courses', icon: 'book-open', perm: 'COURSE_READ' },
        { label: 'Prenotazioni Corsi', hint: 'Lista prenotazioni slot', url: '/reservations', icon: 'calendar', perm: 'USER_READ' },
        { label: 'Cassa & Incassi', hint: 'Pagamenti e ricevute', url: '/payments', icon: 'credit-card', perm: 'PAYMENT_READ' },
        { label: 'Listino Abbonamenti', hint: 'Piani e pacchetti', url: '/subscriptions', icon: 'dumbbell', perm: 'SUBSCRIPTION_READ' },
        { label: 'Report & Statistiche', hint: 'Analisi ed export', url: '/reports', icon: 'file-chart-column', perm: 'REPORT_EXPORT' },
        { label: 'Audit Log Attività', hint: 'Storico operazioni', url: '/activity', icon: 'history', perm: 'AUDIT_READ' },
        { label: 'Comunicazioni Email', hint: 'Invio email ai clienti', url: '/emails', icon: 'mail', perm: 'USER_WRITE' },
        { label: 'Impostazioni & Badge', hint: 'Configurazione palestra', url: '/settings', icon: 'settings', perm: 'SETTINGS_WRITE' }
    ];

    let activeIndex = 0;
    let searchTimer = null;
    let activeAjax = null;

    function allowedNavCommands() {
        const role = localStorage.getItem('user_role') || '';
        let perms = [];
        try { perms = JSON.parse(localStorage.getItem('user_permissions') || '[]'); } catch (e) {}
        const isAdmin = role === 'ADMIN' || perms.includes('ROLE_ADMIN');
        return navCommands.filter(c => isAdmin || !c.perm || perms.includes(c.perm));
    }

    function setActiveItem(idx) {
        const items = results.find('.cp-item');
        if (!items.length) {
            activeIndex = -1;
            return;
        }
        activeIndex = (idx + items.length) % items.length;
        items.removeClass('bg-accent/15 border-accent/30 text-foreground').addClass('border-transparent text-foreground-muted');
        const current = items.eq(activeIndex);
        current.addClass('bg-accent/15 border-accent/30 text-foreground').removeClass('border-transparent text-foreground-muted');
        current[0].scrollIntoView({ block: 'nearest' });
    }

    function renderResults(query, clients) {
        const q = (query || '').trim().toLowerCase();
        const filteredNav = allowedNavCommands().filter(c =>
            !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
        ).slice(0, q ? 4 : 6);

        let html = '';

        if (clients && clients.length > 0) {
            html += '<div class="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">Clienti</div>';
            clients.forEach(u => {
                const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Cliente';
                const initials = ((u.firstName || '?')[0] + (u.lastName || '')[0]).toUpperCase();
                const meta = [u.clientCode ? `#${u.clientCode}` : null, u.email || u.phone || null].filter(Boolean).join(' · ');
                html += `
                    <a href="/clients/${encodeURIComponent(u.id)}" class="cp-item flex items-center gap-3 px-3 py-2 rounded-lg border border-transparent hover:bg-surface-hover transition-colors">
                        <span class="size-7 rounded-lg bg-accent/15 border border-accent/25 text-accent text-[11px] font-bold flex items-center justify-center shrink-0">${gfEscapeHtml(initials)}</span>
                        <span class="min-w-0 flex-1">
                            <span class="block text-xs font-semibold text-foreground truncate">${gfEscapeHtml(fullName)}</span>
                            <span class="block text-[11px] text-foreground-subtle truncate">${gfEscapeHtml(meta || 'Apri scheda cliente')}</span>
                        </span>
                        <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-foreground-subtle shrink-0"></i>
                    </a>`;
            });
        }

        if (filteredNav.length > 0) {
            html += '<div class="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">Sezioni</div>';
            filteredNav.forEach(c => {
                html += `
                    <a href="${c.url}" class="cp-item flex items-center gap-3 px-3 py-2 rounded-lg border border-transparent hover:bg-surface-hover transition-colors">
                        <span class="size-7 rounded-lg bg-surface-subtle border border-surface-border text-foreground-muted flex items-center justify-center shrink-0">
                            <i data-lucide="${c.icon}" class="w-3.5 h-3.5"></i>
                        </span>
                        <span class="min-w-0 flex-1">
                            <span class="block text-xs font-medium text-foreground truncate">${gfEscapeHtml(c.label)}</span>
                            <span class="block text-[11px] text-foreground-subtle truncate">${gfEscapeHtml(c.hint)}</span>
                        </span>
                        <span class="text-[10px] font-mono text-foreground-subtle shrink-0">${gfEscapeHtml(c.url)}</span>
                    </a>`;
            });
        }

        if (!html) {
            html = `<div class="py-8 text-center text-xs text-foreground-muted">Nessun risultato per "<strong>${gfEscapeHtml(query)}</strong>"</div>`;
        }

        results.html(html);
        if (window.lucide) lucide.createIcons();
        setActiveItem(0);
    }

    function openPalette() {
        modal.removeClass('hidden');
        input.val('').trigger('focus');
        renderResults('', []);
    }

    function closePalette() {
        modal.addClass('hidden');
        if (activeAjax) { activeAjax.abort(); activeAjax = null; }
        clearTimeout(searchTimer);
    }

    $('#topbar-search-trigger').on('click', openPalette);
    modal.on('click', function(e) {
        if (e.target === modal[0]) closePalette();
    });

    $(document).on('keydown', function(e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (modal.hasClass('hidden')) openPalette();
            else closePalette();
            return;
        }
        if (modal.hasClass('hidden')) return;

        if (e.key === 'Escape') {
            e.preventDefault();
            closePalette();
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveItem(activeIndex + 1);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveItem(activeIndex - 1);
        } else if (e.key === 'Enter') {
            const current = results.find('.cp-item').eq(activeIndex);
            if (current.length) {
                e.preventDefault();
                window.location.href = current.attr('href');
            }
        }
    });

    input.on('input', function() {
        const q = $(this).val().trim();
        clearTimeout(searchTimer);
        if (activeAjax) { activeAjax.abort(); activeAjax = null; }

        if (q.length < 2) {
            renderResults(q, []);
            return;
        }

        renderResults(q, []);
        searchTimer = setTimeout(() => {
            activeAjax = $.ajax({
                url: `/api/users?page=0&size=6&search=${encodeURIComponent(q)}`,
                type: 'GET',
                success: function(data) {
                    const users = (data && data.content) ? data.content : [];
                    renderResults(q, users);
                }
            });
        }, 180);
    });
}

function initThemeToggle() {
    const btn = $('#theme-toggle-btn');
    if (!btn.length) return;

    function syncThemeIcons() {
        const isLight = document.documentElement.classList.contains('light');
        $('#theme-icon-sun').toggleClass('hidden', !isLight);
        $('#theme-icon-moon').toggleClass('hidden', isLight);
    }

    syncThemeIcons();

    btn.on('click', function() {
        const isLight = document.documentElement.classList.toggle('light');
        localStorage.setItem('gymflow_theme', isLight ? 'light' : 'dark');
        syncThemeIcons();
    });
}

$(document).ready(function() {
    initCommandPalette();
    initThemeToggle();
});




