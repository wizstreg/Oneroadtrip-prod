/**
 * ORT-HEADER.js
 * Gestion unifiée du header OneRoadTrip :
 * - Sélecteur de langue
 * - Authentification Firebase (Google + Email avec création de compte, reset mdp, CGU)
 * - Persistance de la session
 * 
 * Prérequis :
 * - ort-i18n-auth.js chargé AVANT ce script
 * - window.__FIREBASE_CONFIG__ défini (via ort-config.js)
 * 
 * HTML requis dans la page :
 * <select id="langSel" class="langpick"></select>
 * <div class="auth">
 *   <button id="openAuth" class="btn"></button>
 *   <div id="authPop" class="auth-pop">
 *     <button id="btnGoogle" class="btn"></button>
 *     <button id="btnEmail" class="btn"></button>
 *     <button id="btnLogout" class="btn out" style="display:none"></button>
 *   </div>
 * </div>
 */
(function(){
  'use strict';

  // ============================================
  // CONFIGURATION
  // ============================================
  const SUPPORTED_LANGS = (window.ORT_LANGS || ['fr', 'en', 'es', 'it', 'pt', 'ar', 'nl', 'de']);
  const MODAL_ID = 'ortAuthModal';
  const MODAL_ZINDEX = 10000;
  // Langues dans lesquelles la page d'aide existe : /help-fr.html, /help-en.html...
  // Ajouter un code ici quand la page de cette langue est en ligne.
  // Une langue absente de la liste (l'arabe) renvoie vers la page anglaise.
  const HELP_LANGS = ['fr', 'en', 'es', 'it', 'pt', 'de', 'nl'];
  function helpUrl(lang) {
    return '/help-' + (HELP_LANGS.indexOf(lang) !== -1 ? lang : 'en') + '.html';
  }
  // Actualites / Ils parlent de nous / Partenaires : une page par langue,
  // fabriquees par ort_news_pages.py (news-fr.html, media-fr.html, partners-fr.html...).
  // L'arabe renvoie vers la page anglaise, comme l'aide.
  const NEWS_LANGS = HELP_LANGS;
  function newsUrl(lang, rub) {
    return '/' + (rub || 'news') + '-' + (NEWS_LANGS.indexOf(lang) !== -1 ? lang : 'en') + '.html';
  }
  // Libelles des boutons « Ils parlent de nous » et « Partenaires » (grand ecran seulement).
  const NAV_MEDIA = { fr: 'Ils parlent de nous', en: 'In the media', es: 'Hablan de nosotros', it: 'Parlano di noi',
                      pt: 'Falam de nós', de: 'In den Medien', nl: 'In de media', ar: 'In the media' };
  const NAV_PARTNERS = { fr: 'Partenaires', en: 'Partners', es: 'Socios', it: 'Partner',
                         pt: 'Parceiros', de: 'Partner', nl: 'Partners', ar: 'Partners' };

  // ============================================
  // UTILITAIRES
  // ============================================
  
  /** Charge un script externe */
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Failed to load: ' + src));
      document.head.appendChild(s);
    });
  }

  /** Initialise Firebase si pas déjà fait */
  async function ensureFirebase() {
    if (window.firebase?.apps?.length && typeof window.firebase.auth === 'function') return window.firebase;
    
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js');
    
    // Attendre que window.firebase ET firebase.auth soient disponibles (max 2s)
    for (let i = 0; i < 20 && !(window.firebase && typeof window.firebase.auth === 'function'); i++) {
      await new Promise(r => setTimeout(r, 100));
    }
    
    if (!(window.firebase && typeof window.firebase.auth === 'function')) {
      console.error('[ORT-HEADER] Firebase Auth non chargé après timeout');
      throw new Error('Firebase Auth not loaded');
    }
    
    const cfg = window.__FIREBASE_CONFIG__;
    if (!cfg || !cfg.apiKey) {
      console.error('[ORT-HEADER] Configuration Firebase manquante (window.__FIREBASE_CONFIG__)');
      throw new Error('Missing Firebase config');
    }
    
    if (!window.firebase.apps?.length) {
      window.firebase.initializeApp(cfg);
    }
    await window.firebase.auth().setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
    return window.firebase;
  }

  /** Récupère la langue courante — priorise le chemin URL sur les pages statiques */
  /** Dossiers d'itineraires par langue */
  var ITIN_DIRS = {itineraires:'fr',itineraries:'en',rutas:'es',roteiros:'pt',itinerari:'it',masar:'ar',routes:'nl',routen:'de'};

  function getLang() {
    var path = window.location.pathname;

    // 0. Langue memorisee du visiteur : elle gagne sur tout le reste.
    //    L en-tete fait partie de l interface, pas du contenu. Un visiteur
    //    neerlandais qui ouvre un itineraire disponible seulement en anglais
    //    doit garder un en-tete en neerlandais, meme si l adresse est
    //    /itineraries/... et porte ?lang=en.
    try {
      var saved = localStorage.getItem('lang');
      if (saved) {
        saved = String(saved).slice(0, 2).toLowerCase();
        if (SUPPORTED_LANGS.indexOf(saved) !== -1) return saved;
      }
    } catch (e) { /* localStorage indisponible : on continue */ }

    // 1. Itineraires : /itineraires/, /itineraries/, /rutas/...
    var m = path.match(/^\/(itineraires|itineraries|rutas|roteiros|itinerari|masar|routes|routen)\//);
    if (m && ITIN_DIRS[m[1]]) return ITIN_DIRS[m[1]];

    // 2. Blog : /blog/fr/, /blog/en/...
    m = path.match(/^\/blog\/([a-z]{2})\//);
    if (m && SUPPORTED_LANGS.indexOf(m[1]) !== -1) return m[1];

    // 3. Page statique qui declare sa langue : on lui fait confiance
    var declared = document.documentElement.getAttribute('lang');
    if (declared && SUPPORTED_LANGS.indexOf(declared) !== -1) return declared;

    // 4. Fallback : localStorage via ort-i18n.js
    return window.ORT_getLang?.() || 'fr';
  }

  /** Construit l'URL de la meme page dans une autre langue.
   *  Renvoie null si le chemin ne porte pas la langue. */
  function urlForLang(newLang) {
    var path = window.location.pathname;

    // Blog : les articles changent de nom de fichier selon la langue
    // (preparer-voyage-chine -> planning-trip-china). La bonne URL est
    // donnee par les balises <link rel="alternate" hreflang="..."> de la page.
    var m = path.match(/^\/blog\/([a-z]{2})\//);
    if (m && SUPPORTED_LANGS.indexOf(m[1]) !== -1) {
      var alt = document.querySelector('link[rel="alternate"][hreflang="' + newLang + '"]');
      if (alt && alt.href) {
        try { return new URL(alt.href).pathname; } catch (e) { return alt.getAttribute('href'); }
      }
      // Pas de balise (ex: l'index du blog) : on se contente de changer le segment.
      return path.replace(/^\/blog\/[a-z]{2}\//, '/blog/' + newLang + '/');
    }

    // Aide : /help-fr.html -> /help-en.html, seulement si la page existe.
    m = path.match(/^\/help-([a-z]{2})(\.html)?$/);
    if (m) {
      return HELP_LANGS.indexOf(newLang) !== -1 ? '/help-' + newLang + (m[2] || '') : null;
    }

    // Actualites, Ils parlent de nous, Partenaires : /news-fr.html -> /news-en.html.
    m = path.match(/^\/(news|media|partners)-([a-z]{2})(\.html)?$/);
    if (m) {
      return '/' + m[1] + '-' + (NEWS_LANGS.indexOf(newLang) !== -1 ? newLang : 'en') + (m[3] || '');
    }

    // Dossier de presse : /presentations/press-fr.html -> press-en.html (pas d'arabe : anglais).
    m = path.match(/^\/presentations\/press-([a-z]{2})(\.html)?$/);
    if (m) {
      return '/presentations/press-' + (HELP_LANGS.indexOf(newLang) !== -1 ? newLang : 'en') + (m[2] || '');
    }

    // Itineraires : on remplace le dossier. Le slug ne change pas.
    m = path.match(/^\/(itineraires|itineraries|rutas|roteiros|itinerari|masar)\//);
    if (m && ITIN_DIRS[m[1]]) {
      var dirFor = {};
      for (var d in ITIN_DIRS) dirFor[ITIN_DIRS[d]] = d;
      if (dirFor[newLang]) {
        return path.replace(/^\/(itineraires|itineraries|rutas|roteiros|itinerari|masar)\//, '/' + dirFor[newLang] + '/');
      }
    }

    return null;
  }

  /** Récupère les traductions */
  function getT() {
    return window.ORT_I18N_AUTH?.get?.(getLang()) || window.ORT_I18N_AUTH?.en || {};
  }

  // ============================================
  // GESTION DE LA LANGUE
  // ============================================
  function initLangSelector() {
    const sel = document.getElementById('langSel');
    if (!sel) return;

    const T = getT();
    const currentLang = getLang();

    // Remplir le select avec les langues
    sel.innerHTML = '';
    SUPPORTED_LANGS.forEach(code => {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = (window.ORT_LANG_NAMES && window.ORT_LANG_NAMES[code]) || T.langNames?.[code] || code.toUpperCase();
      if (code === currentLang) opt.selected = true;
      sel.appendChild(opt);
    });

    // Appliquer RTL si arabe
    document.documentElement.lang = currentLang;
    document.documentElement.dir = (window.ORT_RTL_LANGS || ['ar']).indexOf(currentLang) !== -1 ? 'rtl' : 'ltr';

    // Événement changement
    sel.addEventListener('change', function() {
      const newLang = this.value;
      localStorage.setItem('lang', newLang);

      // 1. Page statique dont l'URL porte la langue : on change de fichier.
      const target = urlForLang(newLang);
      if (target) {
        window.location.href = target + window.location.search + window.location.hash;
        return;
      }

      // 2. Page dynamique : ancien comportement, on passe la langue en parametre.
      const url = new URL(window.location.href);
      url.searchParams.set('lang', newLang);
      window.location.replace(url.toString());
    });
  }

  // ============================================
  // GESTION DE L'AUTHENTIFICATION
  // ============================================
  let currentUser = null;

  /** Met à jour le label du bouton auth */
  function updateAuthButton(user) {
    const btn = document.getElementById('openAuth');
    const btnLogout = document.getElementById('btnLogout');
    const T = getT();

    if (user && user.emailVerified) {
      const name = user.displayName || (user.email || '').split('@')[0];
      btn.innerHTML = '<span aria-hidden="true">👤</span> <span class="auth-txt">' + name.slice(0, 12) + '</span>';
      if (btnLogout) btnLogout.style.display = '';
    } else if (user && !user.emailVerified && user.providerData?.some(p => p.providerId !== 'password')) {
      // Connecté via Google (pas besoin de vérification email)
      const name = user.displayName || (user.email || '').split('@')[0];
      btn.innerHTML = '<span aria-hidden="true">👤</span> <span class="auth-txt">' + name.slice(0, 12) + '</span>';
      if (btnLogout) btnLogout.style.display = '';
    } else {
      btn.innerHTML = '<span aria-hidden="true">👤</span> <span class="auth-txt">' + (T.login || 'Se connecter') + '</span>';
      if (btnLogout) btnLogout.style.display = 'none';
    }
  }

  /** Initialise les handlers d'authentification */
  async function initAuthHandlers() {
    const btnOpen = document.getElementById('openAuth');
    const pop = document.getElementById('authPop');
    const btnGoogle = document.getElementById('btnGoogle');
    const btnEmail = document.getElementById('btnEmail');
    const btnLogout = document.getElementById('btnLogout');

    if (!btnOpen || !pop) return;

    const T = getT();

    // Labels des boutons
    if (btnGoogle) btnGoogle.textContent = 'Google';
    if (btnEmail) btnEmail.textContent = T.email || 'E-mail';
    if (btnLogout) btnLogout.textContent = T.logout || 'Déconnexion';

    // Force la lisibilité dans le popup (fond blanc) :
    // les boutons héritent du style .btn du header (texte clair sur fond sombre),
    // donc invisibles sur fond blanc. Le style inline gagne toujours sur le CSS.
    [btnGoogle, btnEmail, btnLogout].forEach((b) => {
      if (!b) return;
      b.style.color = '#113f7a';
      b.style.background = '#fff';
      b.style.border = '1px solid #113f7a';
    });

    // Toggle popup
    btnOpen.addEventListener('click', (e) => {
      e.stopPropagation();
      pop.style.display = pop.style.display === 'block' ? 'none' : 'block';
    });

    // Fermer popup si clic ailleurs
    document.addEventListener('click', (e) => {
      if (!btnOpen.contains(e.target) && !pop.contains(e.target)) {
        pop.style.display = 'none';
      }
    });

    // Connexion Google
    if (btnGoogle) {
      btnGoogle.addEventListener('click', async () => {
        try {
          const fb = await ensureFirebase();
          const provider = new firebase.auth.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await fb.auth().signInWithPopup(provider);
          pop.style.display = 'none';
        } catch (e) {
          alert(T.errPopupBlocked + '\n' + (e.message || e.code));
        }
      });
    }

    // Connexion Email → ouvre la modale
    if (btnEmail) {
      btnEmail.addEventListener('click', () => {
        pop.style.display = 'none';
        showEmailModal('login');
      });
    }

    // Déconnexion
    if (btnLogout) {
      btnLogout.addEventListener('click', async () => {
        try {
          const fb = await ensureFirebase();
          await fb.auth().signOut();
          pop.style.display = 'none';
        } catch (e) {
          console.warn('[ORT-HEADER] Logout error:', e);
        }
      });
    }

    // Observer les changements d'état auth - ATTENDRE Firebase d'abord
    try {
      const fb = await ensureFirebase();
      
      // Vérifier immédiatement l'utilisateur actuel
      const currentUserNow = fb.auth().currentUser;
      if (currentUserNow) {
        console.log('[ORT-HEADER] Utilisateur déjà connecté:', currentUserNow.email);
        updateAuthButton(currentUserNow);
      }
      
      // Puis écouter les changements
      fb.auth().onAuthStateChanged((user) => {
        currentUser = user;
        console.log('[ORT-HEADER] Auth state changed:', user ? user.email : 'non connecté');
        updateAuthButton(user);
      });
    } catch (e) {
      console.warn('[ORT-HEADER] Firebase init error:', e);
    }
  }

  // ============================================
  // MODALE EMAIL (Login / Signup / Reset)
  // ============================================
  
  /** Crée ou récupère la modale */
  function getOrCreateModal() {
    let modal = document.getElementById(MODAL_ID);
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.style.cssText = `
      display:none;position:fixed;inset:0;
      background:rgba(0,0,0,.5);
      align-items:center;justify-content:center;
      z-index:${MODAL_ZINDEX};
    `;
    modal.innerHTML = `
      <div class="ort-modal-card" style="
        width:min(440px,92vw);
        background:#fff;
        border-radius:14px;
        border:1px solid #c3d6b6;
        padding:18px;
        box-shadow:0 10px 30px rgba(0,0,0,.16);
        color:#113f7a;
      ">
        <h3 id="ortAuthTitle" style="margin:0 0 6px;font-size:1.2rem"></h3>
        <div id="ortAuthMsg" style="display:none;padding:12px;border-radius:8px;margin:8px 0;border:1px solid"></div>
        
        <input id="ortAuthEmail" type="email" placeholder="" style="
          width:100%;padding:10px 12px;border:1px solid #113f7a;border-radius:10px;margin:8px 0;
          font-size:1rem;
        ">
        
        <div id="ortAuthPwdWrap" style="position:relative">
          <input id="ortAuthPwd" type="password" placeholder="" style="
            width:100%;padding:10px 12px;border:1px solid #113f7a;border-radius:10px;margin:8px 0;
            font-size:1rem;
          ">
          <button id="ortAuthEye" type="button" style="
            position:absolute;right:8px;top:50%;transform:translateY(-50%);
            border:0;background:transparent;cursor:pointer;padding:6px;
          ">👁</button>
        </div>
        
        <div id="ortAuthPwd2Wrap" style="display:none">
          <input id="ortAuthPwd2" type="password" placeholder="" style="
            width:100%;padding:10px 12px;border:1px solid #113f7a;border-radius:10px;margin:8px 0;
            font-size:1rem;
          ">
        </div>
        
        <div id="ortAuthCguWrap" style="display:none;margin:12px 0">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.9rem">
            <input type="checkbox" id="ortAuthCgu" style="width:18px;height:18px">
            <span id="ortAuthCguLabel"></span>
          </label>
        </div>
        
        <p id="ortAuthNote" style="font-size:13px;color:#475569;margin:8px 0"></p>
        
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button id="ortAuthToggle" type="button" style="
            background:none;border:0;color:#113f7a;cursor:pointer;
            text-decoration:underline;padding:0;font-size:0.9rem;
          "></button>
          <button id="ortAuthForgot" type="button" style="
            background:none;border:0;color:#113f7a;cursor:pointer;
            text-decoration:underline;padding:0;margin-left:auto;font-size:0.9rem;
          "></button>
        </div>
        
        <button id="ortAuthResend" type="button" style="
          display:none;background:none;border:0;color:#113f7a;cursor:pointer;
          text-decoration:underline;padding:0;margin-top:8px;font-size:0.9rem;
        "></button>
        
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:12px">
          <button id="ortAuthCancel" type="button" style="
            background:#fff;color:#113f7a;border:1px solid #113f7a;
            border-radius:10px;padding:8px 16px;cursor:pointer;font-weight:600;
          "></button>
          <button id="ortAuthSubmit" type="button" style="
            background:#113f7a;color:#fff;border:1px solid #113f7a;
            border-radius:10px;padding:8px 16px;cursor:pointer;font-weight:600;
          "></button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Fermer si clic sur overlay
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.style.display = 'none';
    });

    // Toggle password visibility
    document.getElementById('ortAuthEye').addEventListener('click', () => {
      const pwd = document.getElementById('ortAuthPwd');
      const pwd2 = document.getElementById('ortAuthPwd2');
      const newType = pwd.type === 'password' ? 'text' : 'password';
      pwd.type = newType;
      if (pwd2) pwd2.type = newType;
    });

    return modal;
  }

  /** Affiche la modale email */
  function showEmailModal(mode) {
    // mode: 'login' | 'signup' | 'reset'
    const modal = getOrCreateModal();
    const T = getT();
    const lang = getLang();

    const title = document.getElementById('ortAuthTitle');
    const msgDiv = document.getElementById('ortAuthMsg');
    const emailInput = document.getElementById('ortAuthEmail');
    const pwdWrap = document.getElementById('ortAuthPwdWrap');
    const pwdInput = document.getElementById('ortAuthPwd');
    const pwd2Wrap = document.getElementById('ortAuthPwd2Wrap');
    const pwd2Input = document.getElementById('ortAuthPwd2');
    const cguWrap = document.getElementById('ortAuthCguWrap');
    const cguCheckbox = document.getElementById('ortAuthCgu');
    const cguLabel = document.getElementById('ortAuthCguLabel');
    const note = document.getElementById('ortAuthNote');
    const toggleBtn = document.getElementById('ortAuthToggle');
    const forgotBtn = document.getElementById('ortAuthForgot');
    const resendBtn = document.getElementById('ortAuthResend');
    const cancelBtn = document.getElementById('ortAuthCancel');
    const submitBtn = document.getElementById('ortAuthSubmit');

    // Reset
    msgDiv.style.display = 'none';
    resendBtn.style.display = 'none';
    emailInput.value = '';
    pwdInput.value = '';
    pwd2Input.value = '';
    cguCheckbox.checked = false;

    // Placeholders
    emailInput.placeholder = T.email || 'E-mail';
    pwdInput.placeholder = T.password || 'Mot de passe';
    pwd2Input.placeholder = T.confirmPassword || 'Confirmer le mot de passe';
    cancelBtn.textContent = T.cancel || 'Annuler';

    // CGU label avec lien
    cguLabel.innerHTML = `${T.acceptCgu || "J'accepte les"} <a href="/cgu-${lang}.html" target="_blank" style="color:#113f7a">${T.cguLink || 'CGU'}</a>`;

    // Configuration selon le mode
    if (mode === 'login') {
      title.textContent = T.loginTitle || 'Se connecter par e-mail';
      pwdWrap.style.display = '';
      pwd2Wrap.style.display = 'none';
      cguWrap.style.display = 'none';
      forgotBtn.style.display = '';
      forgotBtn.textContent = T.forgotPassword || 'Mot de passe oublié ?';
      toggleBtn.textContent = T.noAccountYet || 'Créer un compte';
      submitBtn.textContent = T.validate || 'Valider';
      note.textContent = '';
    } else if (mode === 'signup') {
      title.textContent = T.signupTitle || 'Créer un compte';
      pwdWrap.style.display = '';
      pwd2Wrap.style.display = '';
      cguWrap.style.display = '';
      forgotBtn.style.display = 'none';
      toggleBtn.textContent = T.alreadyHaveAccount || "J'ai déjà un compte";
      submitBtn.textContent = T.create || 'Créer';
      note.textContent = '';
    } else if (mode === 'reset') {
      title.textContent = T.resetTitle || 'Réinitialiser le mot de passe';
      pwdWrap.style.display = 'none';
      pwd2Wrap.style.display = 'none';
      cguWrap.style.display = 'none';
      forgotBtn.style.display = 'none';
      toggleBtn.textContent = T.alreadyHaveAccount || "J'ai déjà un compte";
      submitBtn.textContent = T.sendResetLink || 'Envoyer le lien';
      note.textContent = '';
    }

    // Handlers
    const cleanup = () => {
      toggleBtn.onclick = null;
      forgotBtn.onclick = null;
      cancelBtn.onclick = null;
      submitBtn.onclick = null;
      resendBtn.onclick = null;
    };

    toggleBtn.onclick = () => {
      cleanup();
      if (mode === 'login') showEmailModal('signup');
      else showEmailModal('login');
    };

    forgotBtn.onclick = () => {
      cleanup();
      showEmailModal('reset');
    };

    cancelBtn.onclick = () => {
      cleanup();
      modal.style.display = 'none';
    };

    submitBtn.onclick = () => handleSubmit(mode);

    // Enter key
    const handleEnter = (e) => {
      if (e.key === 'Enter') handleSubmit(mode);
    };
    emailInput.onkeydown = handleEnter;
    pwdInput.onkeydown = handleEnter;
    pwd2Input.onkeydown = handleEnter;

    // Afficher
    modal.style.display = 'flex';
    emailInput.focus();
  }

  /** Affiche un message dans la modale */
  function showModalMsg(text, type) {
    const msgDiv = document.getElementById('ortAuthMsg');
    msgDiv.textContent = text;
    msgDiv.style.display = '';
    if (type === 'success') {
      msgDiv.style.background = '#f0fdf4';
      msgDiv.style.borderColor = '#bbf7d0';
      msgDiv.style.color = '#166534';
    } else {
      msgDiv.style.background = '#fef2f2';
      msgDiv.style.borderColor = '#fecaca';
      msgDiv.style.color = '#dc2626';
    }
  }

  /** Gère la soumission du formulaire */
  async function handleSubmit(mode) {
    const T = getT();
    const modal = document.getElementById(MODAL_ID);
    const emailInput = document.getElementById('ortAuthEmail');
    const pwdInput = document.getElementById('ortAuthPwd');
    const pwd2Input = document.getElementById('ortAuthPwd2');
    const cguCheckbox = document.getElementById('ortAuthCgu');
    const submitBtn = document.getElementById('ortAuthSubmit');
    const resendBtn = document.getElementById('ortAuthResend');
    const msgDiv = document.getElementById('ortAuthMsg');

    const email = (emailInput.value || '').trim().toLowerCase();
    const password = (pwdInput.value || '').trim();
    const password2 = (pwd2Input.value || '').trim();

    msgDiv.style.display = 'none';
    resendBtn.style.display = 'none';

    // Validations
    if (!email) {
      showModalMsg(T.errFillFields, 'error');
      return;
    }
    if (!email.includes('@') || !email.includes('.')) {
      showModalMsg(T.errInvalidEmail, 'error');
      return;
    }

    if (mode === 'login' || mode === 'signup') {
      if (!password) {
        showModalMsg(T.errFillFields, 'error');
        return;
      }
      if (password.length < 6) {
        showModalMsg(T.errPasswordTooShort, 'error');
        return;
      }
    }

    if (mode === 'signup') {
      if (password !== password2) {
        showModalMsg(T.errPasswordMismatch, 'error');
        return;
      }
      if (!cguCheckbox.checked) {
        showModalMsg(T.errAcceptCgu, 'error');
        return;
      }
    }

    // Désactiver le bouton
    const oldText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = '...';

    try {
      const fb = await ensureFirebase();
      const auth = fb.auth();
      const actionUrl = window.location.origin + '/auth-handler.html';

      if (mode === 'signup') {
        // Création de compte
        const result = await auth.createUserWithEmailAndPassword(email, password);
        await result.user.sendEmailVerification({ url: actionUrl });
        showModalMsg((T.msgVerificationSent || '').replace('{email}', email), 'success');
        
        // Bouton renvoyer
        resendBtn.style.display = '';
        resendBtn.textContent = T.msgResendVerification;
        resendBtn.onclick = async () => {
          try {
            const u = auth.currentUser;
            if (u) {
              await u.sendEmailVerification({ url: actionUrl });
              showModalMsg((T.msgVerificationResent || '').replace('{email}', u.email), 'success');
            }
          } catch (e) {
            showModalMsg(T.errGeneric, 'error');
          }
        };

      } else if (mode === 'login') {
        // Connexion
        try { await auth.signOut(); } catch (_) {}
        const result = await auth.signInWithEmailAndPassword(email, password);
        await result.user.reload();
        
        const user = result.user;
        // Vérifier si connecté via provider externe ou email vérifié
        const hasExternalProvider = user.providerData?.some(p => p.providerId !== 'password');
        
        if (hasExternalProvider || user.emailVerified) {
          showModalMsg(T.msgLoginSuccess, 'success');
          setTimeout(() => { modal.style.display = 'none'; }, 1000);
        } else {
          showModalMsg(T.msgEmailNotVerified, 'error');
          resendBtn.style.display = '';
          resendBtn.textContent = T.msgResendVerification;
          resendBtn.onclick = async () => {
            try {
              await user.sendEmailVerification({ url: actionUrl });
              showModalMsg((T.msgVerificationResent || '').replace('{email}', user.email), 'success');
            } catch (e) {
              showModalMsg(T.errGeneric, 'error');
            }
          };
        }

      } else if (mode === 'reset') {
        // Reset mot de passe
        await auth.sendPasswordResetEmail(email, { url: actionUrl });
        showModalMsg(T.msgResetSent, 'success');
      }

    } catch (e) {
      let msg = T.errGeneric;
      switch (e.code) {
        case 'auth/user-not-found':
          // Auto-switch vers signup si user non trouvé en login
          if (mode === 'login') {
            showEmailModal('signup');
            emailInput.value = email;
            pwdInput.value = password;
            showModalMsg(T.errUserNotFound + ' ' + (T.noAccountYet || ''), 'error');
            return;
          }
          msg = T.errUserNotFound;
          break;
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          msg = T.errWrongPassword;
          break;
        case 'auth/email-already-in-use':
          msg = T.errEmailInUse;
          break;
        case 'auth/weak-password':
          msg = T.errWeakPassword;
          break;
        case 'auth/too-many-requests':
          msg = T.errTooManyRequests;
          break;
        case 'auth/network-request-failed':
          msg = T.errNetworkError;
          break;
        case 'auth/invalid-email':
          msg = T.errInvalidEmail;
          break;
      }
      showModalMsg(msg, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = oldText;
    }
  }

  // ============================================
  // INITIALISATION
  // ============================================
  async function init() {
    // Attendre que le DOM soit prêt
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
      return;
    }

    // Sauvegarder la langue détectée
    const lang = getLang();
    localStorage.setItem('lang', lang);

    // Générer le HTML du header si vide
    generateHeaderHTML();

    // Initialiser le sélecteur de langue
    initLangSelector();
    
    // Initialiser Firebase ET les handlers auth
    await initAuthHandlers();

    console.log('[ORT-HEADER] Initialisé - Langue:', lang);
  }

  /** Génère le HTML du header si l'élément est vide */
  function generateHeaderHTML() {
    let header = document.getElementById('site-header');
    if (!header) return;

    // Sur les articles du blog, "site-header" est un <div> vide place a
    // l'interieur d'un <header class="header">. On veut habiller le vrai
    // <header> parent, pas le div : sinon la barre s'affiche sans style.
    if (header.tagName !== 'HEADER') {
      const parentHeader = header.closest('header');
      if (parentHeader) {
        // On enleve les elements fantomes que l'article avait prepares
        // (select et bloc auth caches), ils seront recrees proprement.
        header = parentHeader;
      }
    }
    if (header.querySelector('.header-row-1')) return; // Barre deja construite

    // Vide ce qui restait (le div interne et les elements caches).
    header.innerHTML = '';

    // Sans cette classe, aucun style ne s'applique et le logo sort en grand.
    header.classList.add('ort-hdr');

    const T = getT();
    const lang = getLang();

    // Lien "Actualités" : libellé localisé + style injecté une seule fois,
    // pour qu'il s'affiche correctement sur toutes les pages.
    // Libelles pris dans le socle i18n (ort-i18n-socle.js).
    const lbl = function(key, fallback){
      const e = window.ORT_I18N && window.ORT_I18N[key];
      return (e && (e[lang] || e.en)) || fallback;
    };
    const newsLabel    = lbl('navNews', 'News');
    const catalogLabel = lbl('navCatalog', 'Catalogue');
    const blogLabel    = lbl('navBlog', 'Blog');
    const tripsLabel   = lbl('navTrips', 'Your trips');
    const helpLabel    = lbl('navHelp', 'Help');
    const mediaLabel   = lbl('navMedia', NAV_MEDIA[lang] || NAV_MEDIA.en);
    const partnersLabel = lbl('navPartners', NAV_PARTNERS[lang] || NAV_PARTNERS.en);

    // Habillage de base de la barre.
    // Il etait jusqu'ici recopie dans chaque template ; il vit maintenant ici,
    // pour que n'importe quelle page recoive la meme barre sans rien preparer.
    // Les valeurs de secours (#113f7a...) servent aux pages qui n'ont pas les couleurs du site.
    if (!document.getElementById('ort-hdr-base-style')) {
      const base = document.createElement('style');
      base.id = 'ort-hdr-base-style';
      base.textContent = `
        header.ort-hdr{position:sticky;top:0;z-index:10000;background:var(--p,#113f7a);color:#fff;padding:6px 12px;display:flex;flex-direction:column;gap:0;border-bottom:1px solid rgba(255,255,255,.2);width:100%;transition:transform .25s ease;box-sizing:border-box}
        header.ort-hdr.hdr-hide{transform:translateY(-100%)}
        header.ort-hdr .spacer{flex:1}
        header.ort-hdr .brandlink{display:flex;align-items:center;gap:6px;color:#fff;text-decoration:none;flex-shrink:0}
        header.ort-hdr .brandlink img{width:44px;height:44px}
        @media(min-width:640px){header.ort-hdr .brandlink img{width:56px;height:56px}}
        header.ort-hdr .brand{display:none}
        header.ort-hdr .langpick{appearance:none;background:#fff;border:1px solid var(--pd,#0b2d5c);border-radius:6px;padding:3px 6px;cursor:pointer;color:var(--pd,#0b2d5c);font-size:.78rem;flex-shrink:0}
        header.ort-hdr .auth{position:relative;flex-shrink:0}
        header.ort-hdr .btn{padding:4px 10px;border-radius:8px;border:1px solid #ffffff80;background:#ffffff1a;color:#fff;cursor:pointer;font-size:.82rem;font-weight:600;white-space:nowrap}
        header.ort-hdr .btn:hover{background:#ffffff2b}
        header.ort-hdr .auth-pop{position:absolute;right:0;top:44px;background:#fff;color:var(--pd,#0b2d5c);border:1px solid var(--bd,#dfe3e8);border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.2);padding:12px;display:none;min-width:260px;z-index:100000}
        @media(max-width:480px){header.ort-hdr .auth-pop{min-width:220px;right:-10px}}
        header.ort-hdr .auth-pop .btn.out{background:#fff;color:var(--pd,#0b2d5c);border:1px solid var(--bd,#dfe3e8)}
      `;
      document.head.appendChild(base);
    }

    if (!document.getElementById('ort-nav-style')) {
      const st = document.createElement('style');
      st.id = 'ort-nav-style';
      st.textContent = `
        .header-row-1{display:flex;align-items:center;gap:8px;width:100%;flex-wrap:nowrap;min-width:0}
        .header-row-2{display:none}
        header.ort-hdr .brandlink img{height:56px;width:auto;display:block}
        .ort-nav-link{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;
          border-radius:10px;border:1px solid #ffffff80;background:#ffffff1a;color:#fff;
          text-decoration:none;font-size:14px;white-space:nowrap;flex:0 0 auto;}
        .ort-nav-link:hover{background:#ffffff2b;}

        /* « Ils parlent de nous » et « Partenaires » : boutons a part sur grand ecran seulement.
           En dessous, ils restent accessibles par les onglets de la page Actualites. */
        @media(max-width:1239px){ .ort-nav-link.ort-nav-large{display:none;} }

        /* Ecrans moyens : les libelles retrecissent avant de disparaitre. */
        @media(max-width:900px){
          .ort-nav-link{padding:7px 10px;font-size:13px;gap:5px;}
          header.ort-hdr .brandlink img{height:44px;}
        }
        /* Petits ecrans : on ne garde que les pictos, la barre tient sur une ligne.
           Seuil releve de 720 a 900 depuis l'ajout du lien Aide (5 liens). */
        @media(max-width:900px){
          .ort-nav-link .lbl{display:none;}
          .ort-nav-link{padding:7px 9px;}
          header.ort-hdr .auth-txt{display:none;}
          header.ort-hdr .brand{display:none!important;}
        }
        /* Telephones : 5 pictos, la langue et le compte sur une seule ligne. */
        @media(max-width:480px){
          .header-row-1{gap:4px;}
          .ort-nav-link{padding:6px 6px;}
          header.ort-hdr .brandlink img{height:38px;}
          header.ort-hdr .langpick{max-width:62px;}
          header.ort-hdr .btn{padding:4px 7px;}
        }
        /* Tres petits ecrans : dernier resserrement, plus rien ne deborde. */
        @media(max-width:380px){
          .header-row-1{gap:3px;}
          header.ort-hdr{padding:6px 6px;}
          .ort-nav-link{padding:5px 5px;font-size:12px;}
          header.ort-hdr .brandlink img{height:34px;}
          header.ort-hdr .langpick{max-width:54px;}
        }
      `;
      document.head.appendChild(st);
    }

    header.innerHTML = `
      <div class="header-row-1">
        <a class="brandlink" id="homeLink" href="/index.html">
          <img src="/assets/symbol.webp" alt="Logo">
        </a>
        <div class="spacer"></div>
        <a class="ort-nav-link" id="catalogLink" href="/index.html" aria-label="${catalogLabel}">
          <span aria-hidden="true">📋</span><span class="lbl">${catalogLabel}</span>
        </a>
        <a class="ort-nav-link" id="newsLink" href="${newsUrl(lang)}" aria-label="${newsLabel}">
          <span aria-hidden="true">📰</span><span class="lbl">${newsLabel}</span>
        </a>
        <a class="ort-nav-link ort-nav-large" id="mediaLink" href="${newsUrl(lang, 'media')}" aria-label="${mediaLabel}">
          <span aria-hidden="true">🗞️</span><span class="lbl">${mediaLabel}</span>
        </a>
        <a class="ort-nav-link ort-nav-large" id="partnersLink" href="${newsUrl(lang, 'partners')}" aria-label="${partnersLabel}">
          <span aria-hidden="true">🤝</span><span class="lbl">${partnersLabel}</span>
        </a>
        <a class="ort-nav-link" id="blogLink" href="/blog/" aria-label="${blogLabel}">
          <span aria-hidden="true">✍️</span><span class="lbl">${blogLabel}</span>
        </a>
        <a class="ort-nav-link" id="btnTrips" href="/dashboard_user.html?lang=${lang}" aria-label="${tripsLabel}">
          <span aria-hidden="true">🏠</span><span class="lbl">${tripsLabel}</span>
        </a>
        <a class="ort-nav-link" id="helpLink" href="${helpUrl(lang)}" aria-label="${helpLabel}">
          <span aria-hidden="true">❓</span><span class="lbl">${helpLabel}</span>
        </a>
        <select id="langSel" class="langpick" aria-label="Langue">
          ${SUPPORTED_LANGS.map(function(c){ return '<option value="'+c+'">'+c.toUpperCase()+'</option>'; }).join('')}
        </select>
        <div class="auth">
          <button id="openAuth" class="btn" type="button">
            <span aria-hidden="true">👤</span> <span class="auth-txt">${T.login || 'Se connecter'}</span>
          </button>
          <div id="authPop" class="auth-pop" role="dialog" aria-label="Connexion">
            <button id="btnGoogle" class="btn" type="button">Google</button>
            <button id="btnEmail" class="btn" type="button">E-mail</button>
            <button id="btnLogout" class="btn out" type="button" style="display:none">${T.logout || 'Déconnexion'}</button>
          </div>
        </div>
      </div>
    `;

    // Sélectionner la langue actuelle
    const sel = header.querySelector('#langSel');
    if (sel) sel.value = lang;
  }

  // Lancer l'initialisation
  init();

  // Exposer pour debug
  window.ORT_HEADER = {
    ensureFirebase,
    getLang,
    getT,
    showEmailModal,
    updateAuthButton
  };

})();
