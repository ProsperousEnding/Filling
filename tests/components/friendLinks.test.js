import { createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'

import { BLOG_RUNTIME_CONTEXT_KEY } from '../../src/framework/runtime/runtimeContext.js'
import { useConfigStore } from '../../src/framework/stores/config.js'
import FriendLinksPage from '../../src/framework/views/pageComponents/FriendLinksPage.vue'

it('resolves a local avatar under the base path and recovers after an image error', async () => {
  const pinia = createPinia()
  const store = useConfigStore(pinia)
  const configure = (avatar) =>
    store.initConfig({
      links: {
        friend_links: [
          { name: 'Filling', avatar_url: avatar, url: 'example.org' },
          { name: 'Hidden', url: 'example.net', enabled: false }
        ]
      }
    })
  configure('/avatar.png')
  const wrapper = mount(FriendLinksPage, {
    global: { plugins: [pinia], provide: { [BLOG_RUNTIME_CONTEXT_KEY]: { baseUrl: '/Filling/' } } },
    props: { page: {} }
  })
  expect(wrapper.findAll('.friend-link-card')).toHaveLength(1)
  expect(wrapper.get('a').attributes('href')).toBe('https://example.org')
  expect(wrapper.get('img').attributes('src')).toBe('/Filling/avatar.png')
  await wrapper.get('img').trigger('error')
  expect(wrapper.get('.friend-link-avatar-fallback').text()).toBe('F')
  configure('https://example.org/new.png')
  await wrapper.vm.$nextTick()
  expect(wrapper.get('img').attributes('src')).toBe('https://example.org/new.png')
  wrapper.unmount()
})
