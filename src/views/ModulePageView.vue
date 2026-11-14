<script setup lang="ts">
import { computed } from 'vue';

import ModuleView from '@/components/ModuleView.vue';
import { MODULES } from '@/modules/registry';
import NotFoundView from '@/views/NotFoundView.vue';

const props = defineProps<{ moduleKey: string }>();

const config = computed(() => MODULES[props.moduleKey]);
</script>

<template>
  <ModuleView v-if="config" :config="config" />
  <NotFoundView v-else />
</template>
