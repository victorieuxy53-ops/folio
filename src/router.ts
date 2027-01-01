import { createRouter, createWebHistory } from 'vue-router'
import { authReady, ensureProfile, session } from './lib/auth'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./pages/Home.vue') },
    { path: '/auth', component: () => import('./pages/Auth.vue'), meta: { guest: true } },
    { path: '/app', component: () => import('./pages/Dashboard.vue'), meta: { auth: true } },
    { path: '/app/pro', component: () => import('./pages/ProStudio.vue'), meta: { auth: true } },
    { path: '/app/:id', component: () => import('./pages/Editor.vue'), meta: { auth: true }, props: true },
    { path: '/admin', component: () => import('./pages/Admin.vue'), meta: { admin: true } },
    { path: '/ambassadors', component: () => import('./modules/ambassadors/pages/AmbassadorDashboard.vue'), meta: { auth: true } },
    { path: '/ambassadors/admin', component: () => import('./modules/ambassadors/pages/AmbassadorAdmin.vue'), meta: { admin: true } },
    { path: '/r/:code', component: () => import('./modules/ambassadors/pages/Referral.vue'), props: true },
    { path: '/a-propos', component: () => import('./pages/Legal.vue'), meta: { kind: 'about' } },
    { path: '/contact', component: () => import('./pages/Legal.vue'), meta: { kind: 'contact' } },
    { path: '/confidentialite', component: () => import('./pages/Legal.vue'), meta: { kind: 'privacy' } },
    { path: '/cookies', component: () => import('./pages/Legal.vue'), meta: { kind: 'cookies' } },
    { path: '/conditions', component: () => import('./pages/Legal.vue'), meta: { kind: 'terms' } },
    { path: '/mentions-legales', component: () => import('./pages/Legal.vue'), meta: { kind: 'mentions' } },
    { path: '/:path(.*)*', component: () => import('./pages/NotFound.vue') },
  ],
  scrollBehavior: (to, _from, saved) => saved ?? (to.hash ? { el: to.hash, behavior: 'smooth' } : { top: 0 }),
})

router.beforeEach(async (to, from) => {
  await authReady
  if (!session.value && (to.meta.auth || to.meta.admin)) return { path: '/auth', query: { next: to.fullPath } }
  // La page d'administration indique elle-même à un compte non administrateur qu'il n'y a pas accès.
  if (to.meta.admin) await ensureProfile()
  // Exception : /auth?mode=update sert à choisir un nouveau mot de passe une fois connecté.
  if (to.meta.guest && session.value && to.query.mode !== 'update') return '/app'
  if (from.path === '/' && to.path !== '/' && document.querySelector('script[data-folio-adsense]')) {
    window.location.assign(to.fullPath)
    return false
  }
})
