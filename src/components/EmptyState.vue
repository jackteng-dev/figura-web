<script setup lang="ts">
withDefaults(defineProps<{ icon?: string; compact?: boolean }>(), { icon: 'inbox' })
</script>

<template>
  <div class="fg-empty-state" :class="{ compact }">
    <span class="empty-art" aria-hidden="true"><i class="bi" :class="'bi-' + icon"></i></span>
    <div class="empty-copy"><slot /></div>
    <slot name="actions" />
  </div>
</template>

<style scoped>
.fg-empty-state {
  grid-column: 1 / -1;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  text-align: center;
  padding: clamp(32px, 6vw, 76px) 18px;
  background: white;
  border-radius: 16px;
  color: #343a55;
  font-size: 16px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  white-space: normal;
}
.empty-art {
  display: grid; place-items: center; width: 84px; height: 76px;
  color: #473508; background: #fff3c4; border-radius: 42% 58% 52% 48%;
  font-size: 40px; position: relative;
}
.empty-art::before, .empty-art::after {
  content: ""; width: 10px; height: 10px; background: #eea313;
  position: absolute; right: 0; top: 0; transform: rotate(45deg);
}
.empty-art::after { left: -4px; top: 70%; width: 7px; height: 7px; }
.empty-copy { max-width: 44ch; }
.empty-copy :deep(a) { display: block; margin-top: 10px; }
.fg-empty-state.compact {
  padding: 20px 12px; gap: 10px; color: #555f76;
  background: #f7f8fb; font-size: 14px; border-radius: 10px;
}
.compact .empty-art { width: auto; height: auto; background: none; color: #687590; font-size: 24px; }
.compact .empty-art::before, .compact .empty-art::after { display: none; }
</style>
