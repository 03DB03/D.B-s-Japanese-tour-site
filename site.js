// Shared by index.html, destinations.html and contact.html:
// pop-up dialogs, the demo sign-in and the phone menu.

/* ---------- Dialogs ---------- */

let activeDialog = null;
const dialogTriggers = new WeakMap();
const focusableSelector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

function setOutsideDialogInert(dialog, shouldBeInert, allowedElements = []) {
    if (shouldBeInert) {
        let current = dialog;
        while (current && current !== document.body) {
            const parent = current.parentElement;
            Array.from(parent.children).forEach(sibling => {
                if (sibling === current || allowedElements.includes(sibling) || sibling.hasAttribute('inert')) return;
                sibling.setAttribute('inert', '');
                sibling.dataset.dialogInert = 'true';
            });
            current = parent;
        }
        return;
    }

    document.querySelectorAll('[data-dialog-inert="true"]').forEach(element => {
        element.removeAttribute('inert');
        delete element.dataset.dialogInert;
    });
}

function openAccessibleDialog(dialog, trigger, initialFocus, allowedElements = []) {
    dialogTriggers.set(dialog, trigger || document.activeElement);
    dialog.removeAttribute('inert');
    setOutsideDialogInert(dialog, true, allowedElements);
    activeDialog = dialog;
    requestAnimationFrame(() => (initialFocus || dialog).focus());
}

function closeAccessibleDialog(dialog) {
    const trigger = dialogTriggers.get(dialog);
    dialog.setAttribute('inert', '');
    setOutsideDialogInert(dialog, false);
    if (activeDialog === dialog) activeDialog = null;
    if (trigger && document.contains(trigger)) trigger.focus();
}

// Keep the Tab key inside the open dialog.
document.addEventListener('keydown', function (event) {
    if (event.key !== 'Tab' || !activeDialog) return;
    const focusable = Array.from(activeDialog.querySelectorAll(focusableSelector)).filter(element =>
        !element.closest('[inert]') && (element.offsetWidth || element.offsetHeight || element.getClientRects().length)
    );
    if (!focusable.length) {
        event.preventDefault();
        activeDialog.focus();
        return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
});

/* ---------- Phone menu ---------- */

const mobileMenuToggle = document.getElementById('mobile-menu-toggle');
const mobileMenuButton = document.getElementById('mobile-menu-btn');
const mobileAboutLink = document.getElementById('mobile-about-link');

function closeMobileMenu() {
    mobileMenuToggle.checked = false;
    mobileMenuButton.setAttribute('aria-expanded', 'false');
}

mobileMenuButton.addEventListener('click', function () {
    mobileMenuToggle.checked = !mobileMenuToggle.checked;
    mobileMenuButton.setAttribute('aria-expanded', String(mobileMenuToggle.checked));
    if (mobileMenuToggle.checked) {
        setTimeout(() => document.querySelector('.mobile-nav-item').focus(), 0);
    }
});

// Contact has no About dialog, so it has no #mobile-about-link.
if (mobileAboutLink) {
    mobileAboutLink.addEventListener('click', function (event) {
        event.preventDefault();
        closeMobileMenu();
        document.getElementById('about-link').click();
    });
}

/* ---------- Demo sign-in ----------
   This is a frontend-only demo account system. It does not provide real authentication. */

const signupToggle = document.getElementById('signup-toggle');
const signupOverlay = document.getElementById('signup-dialog');
const authBtn = document.getElementById('auth-btn');
const signoutBtn = document.getElementById('signout-btn');
let isSignUpMode = true;

function isSignedIn() {
    return !!sessionStorage.getItem('signedInUser');
}

function createSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(`${salt}:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showMessage(message, type) {
    const messageDiv = document.getElementById('authMessage');
    messageDiv.textContent = message;
    messageDiv.className = `message ${type}`;
    messageDiv.style.display = 'block';
}

function setAuthMode(signUp) {
    isSignUpMode = signUp;
    const confirmPassword = document.getElementById('authConfirmPassword');
    document.getElementById('auth-title').textContent = signUp ? 'Sign Up' : 'Sign In';
    document.getElementById('auth-submit-btn').textContent = signUp ? 'Sign Up' : 'Sign In';
    document.getElementById('switch-mode-btn').textContent = signUp
        ? 'Already have an account? Sign In'
        : 'Need an account? Sign Up';
    document.getElementById('authPassword').autocomplete = signUp ? 'new-password' : 'current-password';
    confirmPassword.style.display = signUp ? 'block' : 'none';
    confirmPassword.required = signUp;
    document.getElementById('authMessage').style.display = 'none';
}

function openAuthDialog(trigger) {
    closeMobileMenu();
    signupToggle.checked = true;
    openAccessibleDialog(signupOverlay, trigger, document.getElementById('authEmail'));
}

function closeAuthDialog() {
    signupToggle.checked = false;
    closeAccessibleDialog(signupOverlay);
    document.getElementById('authForm').reset();
    setAuthMode(true);
}

function updateAuthUI() {
    const signedInUser = sessionStorage.getItem('signedInUser');
    authBtn.style.display = signedInUser ? 'none' : 'inline-block';
    signoutBtn.style.display = signedInUser ? 'inline-block' : 'none';
    if (signedInUser) signoutBtn.textContent = `Sign out (${signedInUser.split('@')[0]})`;
}

// Handle authentication (Sign Up or Sign In)
async function handleAuth(event) {
    event.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const confirmPassword = document.getElementById('authConfirmPassword').value;

    if (!isValidEmail(email)) return showMessage('Please enter a valid email address.', 'error');
    if (password.length < 8) return showMessage('Password must be at least 8 characters long.', 'error');

    const users = JSON.parse(localStorage.getItem('demoUsersV2') || '[]');
    const existingUser = users.find(user => user.email === email);

    if (isSignUpMode) {
        if (password !== confirmPassword) return showMessage('Passwords do not match.', 'error');
        if (existingUser) return showMessage('Email already exists. Please sign in instead.', 'error');
        const salt = createSalt();
        users.push({ email, salt, passwordHash: await hashPassword(password, salt) });
        localStorage.setItem('demoUsersV2', JSON.stringify(users));
        showMessage('Demo account created in this browser.', 'success');
    } else {
        if (!existingUser) return showMessage('Email not found. Please sign up first.', 'error');
        if (existingUser.passwordHash !== await hashPassword(password, existingUser.salt)) {
            return showMessage('Incorrect password. Please try again.', 'error');
        }
        showMessage('Signed in to the frontend demo.', 'success');
    }

    sessionStorage.setItem('signedInUser', email);
    document.getElementById('authForm').reset();
    // Leave the success message up long enough to read.
    setTimeout(() => {
        closeAuthDialog();
        updateAuthUI();
    }, 1500);
}

function showNotification(message, type = 'success') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.setAttribute('role', 'status');
    notification.textContent = message;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
}

authBtn.addEventListener('click', () => openAuthDialog(authBtn));
document.getElementById('auth-close').addEventListener('click', closeAuthDialog);
document.getElementById('switch-mode-btn').addEventListener('click', () => setAuthMode(!isSignUpMode));
signoutBtn.addEventListener('click', function () {
    sessionStorage.removeItem('signedInUser');
    updateAuthUI();
    showNotification('Successfully signed out!');
});

document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (signupToggle.checked) closeAuthDialog();
    else closeMobileMenu();
});

// Some browsers restore ticked checkboxes on reload, which would reopen the menu or the sign-in box.
signupToggle.checked = false;
closeMobileMenu();
updateAuthUI();
