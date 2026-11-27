import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/owners',
      name: 'owner-list',
      component: () => import('@/views/owners/OwnerListView.vue'),
    },
    {
      path: '/owners/new',
      name: 'owner-create',
      component: () => import('@/views/owners/OwnerFormView.vue'),
    },
    {
      path: '/owners/:id/edit',
      name: 'owner-edit',
      component: () => import('@/views/owners/OwnerFormView.vue'),
    },
    {
      path: '/payment-categories',
      name: 'payment-category-list',
      component: () => import('@/views/payment-categories/PaymentCategoryListView.vue'),
    },
    {
      path: '/payment-categories/new',
      name: 'payment-category-create',
      component: () => import('@/views/payment-categories/PaymentCategoryFormView.vue'),
    },
    {
      path: '/payment-categories/:id/edit',
      name: 'payment-category-edit',
      component: () => import('@/views/payment-categories/PaymentCategoryFormView.vue'),
    },
    {
      path: '/category-matches',
      name: 'category-match-list',
      component: () => import('@/views/category-matches/CategoryMatchListView.vue'),
    },
    {
      path: '/category-matches/new',
      name: 'category-match-create',
      component: () => import('@/views/category-matches/CategoryMatchFormView.vue'),
    },
    {
      path: '/category-matches/:id/edit',
      name: 'category-match-edit',
      component: () => import('@/views/category-matches/CategoryMatchFormView.vue'),
    },
    {
      path: '/payment-templates',
      name: 'payment-template-list',
      component: () => import('@/views/payment-templates/PaymentTemplateListView.vue'),
    },
    {
      path: '/payment-templates/new',
      name: 'payment-template-create',
      component: () => import('@/views/payment-templates/PaymentTemplateFormView.vue'),
    },
    {
      path: '/payment-templates/:id/edit',
      name: 'payment-template-edit',
      component: () => import('@/views/payment-templates/PaymentTemplateFormView.vue'),
    },
    {
      path: '/payments',
      name: 'payment-list',
      component: () => import('@/views/payments/PaymentListView.vue'),
    },
    {
      path: '/payments/new',
      name: 'payment-create',
      component: () => import('@/views/payments/PaymentFormView.vue'),
    },
    {
      path: '/payments/:id/edit',
      name: 'payment-edit',
      component: () => import('@/views/payments/PaymentFormView.vue'),
    },
    {
      path: '/payments/:id',
      name: 'payment-detail',
      component: () => import('@/views/payments/PaymentDetailView.vue'),
    },
    {
      path: '/payment-batches',
      name: 'payment-batch-list',
      component: () => import('@/views/payment-batches/PaymentBatchListView.vue'),
    },
    {
      path: '/payment-charts',
      name: 'payment-charts',
      component: () => import('@/views/payment-charts/PaymentChartsView.vue'),
    },
    {
      path: '/payment-comparison',
      name: 'payment-comparison',
      component: () => import('@/views/payment-comparison/PaymentComparisonView.vue'),
    },
    {
      path: '/sharing',
      name: 'sharing',
      component: () => import('@/views/sharing/SharingView.vue'),
    },
  ],
})

export default router
