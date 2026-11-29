<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue'
import * as z from 'zod'
import { isAxiosError } from 'axios'
import type { FormError, FormSubmitEvent } from '@nuxt/ui'
import { auth as authApi } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { fieldErrors } from '@/utils/violations'

const auth = useAuthStore()
const toast = useToast()

// Email

const emailSchema = z.object({
  email: z.email('Enter a valid email').max(180, 'Use 180 characters or fewer'),
  currentPassword: z.string().min(1, 'Enter your current password'),
})

type EmailSchema = z.output<typeof emailSchema>

const emailForm = useTemplateRef('emailForm')
const emailState = reactive({ email: auth.user?.email ?? '', currentPassword: '' })
const emailFailed = ref(false)

const validateEmail = (state: Partial<EmailSchema>): FormError[] =>
  state.email?.trim().toLowerCase() === auth.user?.email
    ? [{ name: 'email', message: 'This is already your email' }]
    : []

async function onEmailSubmit({ data }: FormSubmitEvent<EmailSchema>) {
  emailFailed.value = false
  try {
    await auth.changeEmail(data.currentPassword, data.email)
    emailState.email = auth.user?.email ?? data.email
    emailState.currentPassword = ''
    toast.add({
      title: 'Email changed',
      description: `You now sign in as ${emailState.email}.`,
      icon: 'i-lucide-check',
      color: 'success',
    })
  } catch (e) {
    if (isAxiosError(e) && e.response?.status === 409) {
      emailForm.value?.setErrors([{ name: 'email', message: 'This email is already in use' }])
      return
    }
    const errors = fieldErrors(e, ['email', 'currentPassword'] as const)
    emailForm.value?.setErrors(errors)
    emailFailed.value = !errors.length
  }
}

// Password

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: z
    .string()
    .min(6, 'Use at least 6 characters')
    .max(4096, 'Use 4096 characters or fewer'),
  confirmPassword: z.string(),
})

type PasswordSchema = z.output<typeof passwordSchema>

const passwordForm = useTemplateRef('passwordForm')
const passwordState = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const passwordFailed = ref(false)

const validatePassword = (state: Partial<PasswordSchema>): FormError[] => {
  const errors: FormError[] = []
  if (state.newPassword && state.newPassword === state.currentPassword) {
    errors.push({ name: 'newPassword', message: 'Choose a different password' })
  }
  if (state.confirmPassword !== state.newPassword) {
    errors.push({ name: 'confirmPassword', message: 'Passwords do not match' })
  }
  return errors
}

async function onPasswordSubmit({ data }: FormSubmitEvent<PasswordSchema>) {
  passwordFailed.value = false
  try {
    await authApi.changePassword(data.currentPassword, data.newPassword)
    Object.assign(passwordState, { currentPassword: '', newPassword: '', confirmPassword: '' })
    toast.add({
      title: 'Password changed',
      description: 'Use the new password next time you sign in.',
      icon: 'i-lucide-check',
      color: 'success',
    })
  } catch (e) {
    const errors = fieldErrors(e, ['currentPassword', 'newPassword'] as const, {
      plainPassword: 'newPassword',
    })
    passwordForm.value?.setErrors(errors)
    passwordFailed.value = !errors.length
  }
}

const fieldClass = 'flex max-sm:flex-col justify-between items-start gap-4'
</script>

<template>
  <!-- Both forms validate on submit only, like login: a blur error shifts the layout mid-click. -->
  <UForm
    id="email"
    ref="emailForm"
    :schema="emailSchema"
    :state="emailState"
    :validate="validateEmail"
    :validate-on="[]"
    @submit="onEmailSubmit"
  >
    <UPageCard
      title="Email"
      description="The address you sign in with."
      variant="naked"
      orientation="horizontal"
      class="mb-4"
    >
      <UButton
        form="email"
        label="Change email"
        color="neutral"
        type="submit"
        loading-auto
        class="w-fit lg:ms-auto"
      />
    </UPageCard>

    <UPageCard variant="subtle">
      <UAlert
        v-if="emailFailed"
        role="alert"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not change your email. Please try again."
      />
      <UFormField name="email" label="Email" required :class="fieldClass">
        <UInput v-model="emailState.email" type="email" autocomplete="email" class="w-64" />
      </UFormField>
      <USeparator />
      <UFormField
        name="currentPassword"
        label="Current password"
        description="Confirms it is you."
        required
        :class="fieldClass"
      >
        <UInput
          v-model="emailState.currentPassword"
          type="password"
          autocomplete="current-password"
          class="w-64"
        />
      </UFormField>
    </UPageCard>
  </UForm>

  <UForm
    id="password"
    ref="passwordForm"
    :schema="passwordSchema"
    :state="passwordState"
    :validate="validatePassword"
    :validate-on="[]"
    @submit="onPasswordSubmit"
  >
    <UPageCard
      title="Password"
      description="Confirm your current password before setting a new one."
      variant="naked"
      orientation="horizontal"
      class="mb-4"
    >
      <UButton
        form="password"
        label="Change password"
        color="neutral"
        type="submit"
        loading-auto
        class="w-fit lg:ms-auto"
      />
    </UPageCard>

    <UPageCard variant="subtle">
      <UAlert
        v-if="passwordFailed"
        role="alert"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not change your password. Please try again."
      />
      <UFormField name="currentPassword" label="Current password" required :class="fieldClass">
        <UInput
          v-model="passwordState.currentPassword"
          type="password"
          autocomplete="current-password"
          class="w-64"
        />
      </UFormField>
      <USeparator />
      <UFormField
        name="newPassword"
        label="New password"
        description="At least 6 characters."
        required
        :class="fieldClass"
      >
        <UInput
          v-model="passwordState.newPassword"
          type="password"
          autocomplete="new-password"
          class="w-64"
        />
      </UFormField>
      <USeparator />
      <UFormField name="confirmPassword" label="Confirm new password" required :class="fieldClass">
        <UInput
          v-model="passwordState.confirmPassword"
          type="password"
          autocomplete="new-password"
          class="w-64"
        />
      </UFormField>
    </UPageCard>
  </UForm>
</template>
