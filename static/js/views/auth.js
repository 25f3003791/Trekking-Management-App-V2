/* Authentication pages: sign in and trekker registration. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  TMA.views = TMA.views || {};
  const { store } = TMA;

  const AuthArt = {
    props: { title: String, copy: String, variant: { type: String, default: "login" } },
    template: `
      <div class="auth-art">
        <svg viewBox="0 0 700 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" class="auth-art-svg">
          <rect width="700" height="900" fill="#123f33"/>
          <circle cx="520" cy="220" r="90" fill="#d9b26a" opacity=".9"/>
          <path d="M0 620 L150 470 L280 570 L410 400 L560 560 L680 470 L700 500 L700 900 L0 900 Z" fill="#1b5745"/>
          <path d="M0 720 L130 620 L260 690 L380 560 L520 700 L630 620 L700 670 L700 900 L0 900 Z" fill="#0d332a"/>
          <path d="M0 820 L110 750 L230 800 L360 700 L500 810 L620 740 L700 780 L700 900 L0 900 Z" fill="#09251e"/>
          <g fill="#09251e">
            <path d="M90 790 L110 730 L130 790 Z"/><path d="M150 800 L170 738 L190 800 Z"/>
            <path d="M540 800 L560 740 L580 800 Z"/><path d="M600 808 L620 748 L640 808 Z"/>
          </g>
          <g stroke="#f4f0e8" fill="none" opacity=".35" stroke-width="1.5">
            <path d="M380 330 q9 -8 18 0 q9 -8 18 0"/>
            <path d="M440 300 q7 -6 14 0 q7 -6 14 0"/>
          </g>
        </svg>
        <div class="auth-art-content">
          <div class="d-flex align-items-center gap-2 mb-4">
            <brand-mark />
            <span class="brand-text"><span class="brand-name">Trailblaze</span><span class="brand-sub">Trek management</span></span>
          </div>
          <div class="flex-grow-1 d-flex flex-column justify-content-center">
            <h2>{{ title }}</h2>
            <p>{{ copy }}</p>
            <div class="auth-art-rule"></div>
            <div class="auth-art-stats">
              <div><strong>180+</strong><span>departures</span></div>
              <div><strong>4.8/5</strong><span>rating</span></div>
              <div><strong>12 yrs</strong><span>on the trail</span></div>
            </div>
          </div>
          <p class="auth-art-foot">“The mountains are calling and I must go.” — John Muir</p>
        </div>
      </div>`,
  };

  const LoginView = {
    components: { AuthArt },
    setup() {
      const form = Vue.reactive({ email: "", password: "" });
      const errors = Vue.reactive({});
      const message = Vue.ref("");
      const busy = Vue.ref(false);
      const showPassword = Vue.ref(false);

      const submit = async () => {
        message.value = "";
        Object.keys(errors).forEach((k) => delete errors[k]);
        if (!form.email) errors.email = "Enter your email address.";
        if (!form.password) errors.password = "Enter your password.";
        if (Object.keys(errors).length) return;

        busy.value = true;
        try {
          const user = await store.login({ email: form.email.trim(), password: form.password });
          store.toast("Welcome back, " + user.name.split(" ")[0] + ".", "success");
          const redirect = store.state.route.query.redirect;
          store.navigate(redirect && redirect.startsWith("/") ? redirect : store.roleHome(user.role));
        } catch (err) {
          message.value = err.message;
          if (err.errors) Object.assign(errors, err.errors);
        } finally {
          busy.value = false;
        }
      };

      const fill = (email, password) => {
        form.email = email;
        form.password = password;
        message.value = "";
      };

      Vue.onMounted(() => {
        if (store.state.auth.user) store.navigate(store.roleHome(store.state.auth.user.role));
      });

      return { form, errors, message, busy, showPassword, submit, fill, store };
    },
    template: `
      <div class="auth-shell">
        <auth-art class="d-none d-lg-block" title="Welcome back to base camp." copy="Your bookings, trek briefs and leader notes — all in one place." />
        <div class="auth-form-side">
          <div class="auth-form-inner">
            <a class="auth-back" href="#/" @click.prevent="store.navigate('/')"><i class="bi bi-arrow-left"></i> Back to home</a>
            <span class="eyebrow">Sign in</span>
            <h1 class="display-md mb-2">Good to see you.</h1>
            <p class="lead-soft mb-4">Sign in to manage your bookings and trek history.</p>

            <div v-if="message" class="alert-soft clay mb-3"><i class="bi bi-exclamation-circle me-2"></i>{{ message }}</div>

            <form @submit.prevent="submit" novalidate>
              <div class="mb-3">
                <label class="form-label" for="login-email">Email address</label>
                <input id="login-email" v-model.trim="form.email" type="email" class="form-control" :class="{ 'is-invalid': errors.email }" placeholder="you@example.com" autocomplete="email" />
                <div v-if="errors.email" class="invalid-feedback d-block">{{ errors.email }}</div>
              </div>
              <div class="mb-3">
                <div class="d-flex justify-content-between">
                  <label class="form-label" for="login-password">Password</label>
                  <button type="button" class="filter-reset" @click="showPassword = !showPassword">{{ showPassword ? 'Hide' : 'Show' }}</button>
                </div>
                <input id="login-password" v-model="form.password" :type="showPassword ? 'text' : 'password'" class="form-control" :class="{ 'is-invalid': errors.password }" placeholder="Your password" autocomplete="current-password" />
                <div v-if="errors.password" class="invalid-feedback d-block">{{ errors.password }}</div>
              </div>
              <button class="btn btn-brand w-100 btn-lg" type="submit" :disabled="busy">
                <span v-if="busy" class="spinner-border spinner-border-sm"></span>
                <template v-else>Sign in <i class="bi bi-arrow-right"></i></template>
              </button>
            </form>

            <p class="auth-switch">New to Trailblaze? <a href="#/register" @click.prevent="store.navigate('/register')">Create an account</a></p>

            <div class="demo-box">
              <div class="demo-box-head"><i class="bi bi-stars"></i> Demo accounts</div>
              <p class="mb-2" style="font-size:.78rem">For evaluation, use any of these pre-seeded logins.</p>
              <div class="d-flex flex-column gap-2">
                <button type="button" class="demo-cred" @click="fill('ananya@example.com', 'Trekker@123')">
                  <span><strong>Trekker</strong><small>ananya@example.com</small></span><code>Trekker@123</code>
                </button>
                <button type="button" class="demo-cred" @click="fill('tenzin@trailblaze.in', 'Staff@123')">
                  <span><strong>Trek staff</strong><small>tenzin@trailblaze.in</small></span><code>Staff@123</code>
                </button>
                <button type="button" class="demo-cred" @click="fill('admin@trailblaze.in', 'Admin@12345')">
                  <span><strong>Administrator</strong><small>admin@trailblaze.in</small></span><code>Admin@12345</code>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>`,
  };

  const RegisterView = {
    components: { AuthArt },
    setup() {
      const form = Vue.reactive({ name: "", email: "", phone: "", city: "", password: "", confirm: "", agree: false });
      const errors = Vue.reactive({});
      const message = Vue.ref("");
      const busy = Vue.ref(false);
      const showPassword = Vue.ref(false);

      const strength = Vue.computed(() => {
        const value = form.password;
        let score = 0;
        if (value.length >= 8) score++;
        if (/[A-Z]/.test(value)) score++;
        if (/[0-9]/.test(value)) score++;
        if (/[^A-Za-z0-9]/.test(value)) score++;
        return score;
      });

      const strengthLabel = Vue.computed(() => ["Too short", "Weak", "Fair", "Good", "Strong"][strength.value]);
      const strengthColor = Vue.computed(() => ["#b9b2a2", "#c96f4a", "#d9a441", "#5f8a5b", "#2f6b4f"][strength.value]);

      const submit = async () => {
        message.value = "";
        Object.keys(errors).forEach((k) => delete errors[k]);
        if (!form.name.trim()) errors.name = "Tell us your name.";
        if (!form.email.trim()) errors.email = "Enter your email address.";
        else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) errors.email = "Enter a valid email address.";
        if (form.phone && !/^[0-9+\-\s()]{7,20}$/.test(form.phone)) errors.phone = "Enter a valid phone number.";
        if (!form.password) errors.password = "Choose a password.";
        else if (form.password.length < 8) errors.password = "Use at least 8 characters.";
        else if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) errors.password = "Include at least one letter and one number.";
        if (form.password !== form.confirm) errors.confirm = "Passwords do not match.";
        if (!form.agree) errors.agree = "Please accept the trekker terms.";
        if (Object.keys(errors).length) return;

        busy.value = true;
        try {
          const user = await store.register({
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || null,
            city: form.city.trim() || null,
            password: form.password,
          });
          store.toast("Welcome to Trailblaze, " + user.name.split(" ")[0] + "!", "success");
          store.navigate("/app");
        } catch (err) {
          message.value = err.message;
          if (err.errors) Object.assign(errors, err.errors);
        } finally {
          busy.value = false;
        }
      };

      Vue.onMounted(() => {
        if (store.state.auth.user) store.navigate(store.roleHome(store.state.auth.user.role));
      });

      return { form, errors, message, busy, showPassword, strength, strengthLabel, strengthColor, submit, store };
    },
    template: `
      <div class="auth-shell">
        <auth-art class="d-none d-lg-block" title="Your first trek starts here." copy="Create a free account to reserve seats, get trek briefs and keep your summit history in one place." />
        <div class="auth-form-side">
          <div class="auth-form-inner">
            <a class="auth-back" href="#/" @click.prevent="store.navigate('/')"><i class="bi bi-arrow-left"></i> Back to home</a>
            <span class="eyebrow">Create account</span>
            <h1 class="display-md mb-2">Join the trail.</h1>
            <p class="lead-soft mb-4">One account for every Trailblaze departure.</p>

            <div v-if="message" class="alert-soft clay mb-3"><i class="bi bi-exclamation-circle me-2"></i>{{ message }}</div>

            <form @submit.prevent="submit" novalidate>
              <div class="mb-3">
                <label class="form-label" for="reg-name">Full name</label>
                <input id="reg-name" v-model.trim="form.name" class="form-control" :class="{ 'is-invalid': errors.name }" placeholder="Ananya Sharma" autocomplete="name" />
                <div v-if="errors.name" class="invalid-feedback d-block">{{ errors.name }}</div>
              </div>
              <div class="row g-3">
                <div class="col-md-7">
                  <label class="form-label" for="reg-email">Email address</label>
                  <input id="reg-email" v-model.trim="form.email" type="email" class="form-control" :class="{ 'is-invalid': errors.email }" placeholder="you@example.com" autocomplete="email" />
                  <div v-if="errors.email" class="invalid-feedback d-block">{{ errors.email }}</div>
                </div>
                <div class="col-md-5">
                  <label class="form-label" for="reg-phone">Phone <span class="text-muted-soft">(optional)</span></label>
                  <input id="reg-phone" v-model.trim="form.phone" class="form-control" :class="{ 'is-invalid': errors.phone }" placeholder="+91 98765 43210" autocomplete="tel" />
                  <div v-if="errors.phone" class="invalid-feedback d-block">{{ errors.phone }}</div>
                </div>
              </div>
              <div class="mt-3">
                <label class="form-label" for="reg-city">City <span class="text-muted-soft">(optional)</span></label>
                <input id="reg-city" v-model.trim="form.city" class="form-control" :class="{ 'is-invalid': errors.city }" placeholder="Bengaluru" autocomplete="address-level2" />
                <div v-if="errors.city" class="invalid-feedback d-block">{{ errors.city }}</div>
              </div>
              <div class="mt-3">
                <div class="d-flex justify-content-between">
                  <label class="form-label" for="reg-password">Password</label>
                  <button type="button" class="filter-reset" @click="showPassword = !showPassword">{{ showPassword ? 'Hide' : 'Show' }}</button>
                </div>
                <input id="reg-password" v-model="form.password" :type="showPassword ? 'text' : 'password'" class="form-control" :class="{ 'is-invalid': errors.password }" placeholder="At least 8 characters" autocomplete="new-password" />
                <div v-if="errors.password" class="invalid-feedback d-block">{{ errors.password }}</div>
                <div class="strength-meter mt-2" v-if="form.password">
                  <span v-for="n in 4" :key="n" :class="{ on: strength >= n }" :style="{ background: strength >= n ? strengthColor : '' }"></span>
                  <em>{{ strengthLabel }}</em>
                </div>
              </div>
              <div class="mt-3">
                <label class="form-label" for="reg-confirm">Confirm password</label>
                <input id="reg-confirm" v-model="form.confirm" :type="showPassword ? 'text' : 'password'" class="form-control" :class="{ 'is-invalid': errors.confirm }" placeholder="Repeat your password" autocomplete="new-password" />
                <div v-if="errors.confirm" class="invalid-feedback d-block">{{ errors.confirm }}</div>
              </div>
              <div class="form-check mt-3">
                <input class="form-check-input" type="checkbox" id="agree" v-model="form.agree" />
                <label class="form-check-label" for="agree" style="font-size:.83rem">
                  I accept the trekker terms, cancellation policy and safety guidelines.
                </label>
                <div v-if="errors.agree" class="text-clay mt-1" style="font-size:.78rem">{{ errors.agree }}</div>
              </div>
              <button class="btn btn-brand w-100 btn-lg mt-3" type="submit" :disabled="busy">
                <span v-if="busy" class="spinner-border spinner-border-sm"></span>
                <template v-else>Create my account <i class="bi bi-arrow-right"></i></template>
              </button>
            </form>

            <p class="auth-switch">Already have an account? <a href="#/login" @click.prevent="store.navigate('/login')">Sign in</a></p>
            <p class="text-muted-soft text-center mt-3" style="font-size:.72rem">Staff accounts are created by the administrator and cannot self-register.</p>
          </div>
        </div>
      </div>`,
  };

  Object.assign(TMA.views, { LoginView, RegisterView });
})();
