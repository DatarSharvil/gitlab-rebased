<script setup lang="ts">
interface Props {
    isOpen: boolean;
    title: string;
    message: string;
}

defineProps<Props>();
const emit = defineEmits<{
    (e: "confirm"): void;
    (e: "cancel"): void;
}>();
</script>

<template>
    <Teleport to="body">
        <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center">
            <!-- Backdrop -->
            <div class="absolute inset-0 bg-black/50" @click="emit('cancel')"></div>

            <!-- Dialog -->
            <div class="relative bg-white dark:bg-neutral-950 rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
                <h3 class="text-lg font-semibold text-neutral-900 dark:text-white mb-2">
                    {{ title }}
                </h3>
                <p class="text-neutral-600 dark:text-neutral-300 mb-6">
                    {{ message }}
                </p>
                <div class="flex justify-end gap-3">
                    <button
                        class="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
                        @click="emit('cancel')"
                    >
                        Cancel
                    </button>
                    <button
                        class="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                        @click="emit('confirm')"
                    >
                        Confirm
                    </button>
                </div>
            </div>
        </div>
    </Teleport>
</template>
