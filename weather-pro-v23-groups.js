/* Weather Pro V23 — secure group chats (Firebase Firestore, no Storage/Node runtime). */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  const notify = (message, error = false) => {
    if (typeof window.showNotification === 'function') window.showNotification(message, error);
    else console[error ? 'warn' : 'info']('[WeatherPro/Groups]', message);
  };
  const uidNow = () => fbAuth?.currentUser?.uid || fbUser?.uid || '';
  const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
  let groupListBusy = false;
  let openingGroup = false;

  function setGroupAvatar(node, name) {
    if (!node) return;
    node.classList.add('wp23-avatar', 'wp23-group-avatar');
    node.replaceChildren();
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-users';
    icon.setAttribute('aria-hidden', 'true');
    node.appendChild(icon);
    node.setAttribute('aria-label', `Группа ${name || ''}`.trim());
  }

  function closeGroupModal() {
    const modal = $('wp23GroupModal');
    if (modal) modal.hidden = true;
  }

  async function loadFriendsForGroup() {
    const uid = uidNow();
    if (!uid || !fbDb) throw new Error('Войдите в аккаунт Weather Pro.');
    const snap = await fbDb.collection('friendships').where('members', 'array-contains', uid).get();
    const friendIds = [...new Set(snap.docs
      .map(doc => doc.data()?.members || [])
      .flat()
      .filter(id => typeof id === 'string' && id && id !== uid))].slice(0, 60);
    const profiles = await Promise.all(friendIds.map(async id => {
      try {
        const profile = await window.wp23LoadPublicProfile?.(id);
        return { uid: id, profile: profile || {} };
      } catch (_) { return { uid: id, profile: {} }; }
    }));
    return profiles.map(item => ({
      uid: item.uid,
      name: String(item.profile.displayName || item.profile.name || 'Пользователь').slice(0, 48),
      profile: item.profile
    }));
  }

  async function openGroupCreator() {
    const modal = $('wp23GroupModal');
    const list = $('wp23GroupFriendPicker');
    const status = $('wp23GroupCreateStatus');
    if (!modal || !list) return;
    if (!uidNow()) return notify('Сначала войдите в аккаунт.', true);
    modal.hidden = false;
    list.replaceChildren();
    if (status) status.textContent = 'Загружаем список друзей…';
    try {
      const friends = await loadFriendsForGroup();
      if (!friends.length) {
        if (status) status.textContent = 'Для создания группы добавьте минимум двух друзей.';
        return;
      }
      if (status) status.textContent = `Выберите от 2 до 9 друзей. Вы будете администратором группы.`;
      friends.forEach(friend => {
        const label = document.createElement('label');
        label.className = 'wp23-group-friend';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'wp23GroupMember';
        checkbox.value = friend.uid;
        const avatar = document.createElement('span');
        avatar.className = 'wp23-group-friend-avatar';
        if (typeof window.wp23PaintAvatar === 'function') window.wp23PaintAvatar(avatar, friend.profile, friend.name);
        const name = document.createElement('span');
        name.className = 'wp23-group-friend-name';
        name.textContent = friend.name;
        label.append(checkbox, avatar, name);
        list.appendChild(label);
      });
    } catch (error) {
      if (status) status.textContent = 'Не удалось загрузить друзей: ' + (error.code || error.message);
      notify('Не удалось подготовить список друзей.', true);
    }
  }

  async function createGroup(event) {
    event?.preventDefault();
    const uid = uidNow();
    if (!uid || !fbDb || typeof firebase === 'undefined' || !firebase.firestore) return notify('Войдите в аккаунт для создания группы.', true);
    const name = String($('wp23GroupName')?.value || '').trim().slice(0, 48);
    const selected = [...document.querySelectorAll('input[name="wp23GroupMember"]:checked')]
      .map(input => String(input.value)).filter(value => value && value !== uid);
    const unique = [...new Set(selected)].slice(0, 9);
    const status = $('wp23GroupCreateStatus');
    const button = $('wp23GroupCreateSubmit');
    if (!name || name.length < 2) { if (status) status.textContent = 'Название группы должно содержать минимум 2 символа.'; return; }
    if (unique.length < 2) { if (status) status.textContent = 'Выберите минимум двух друзей.'; return; }
    if (unique.length > 9) { if (status) status.textContent = 'В группе может быть до 10 участников вместе с вами.'; return; }
    if (button) button.disabled = true;
    if (status) status.textContent = 'Создаём группу…';
    try {
      const ref = fbDb.collection('groupChats').doc();
      await ref.set({
        name,
        members: [uid, ...unique],
        admins: [uid],
        ownerUid: uid,
        lastMessage: 'Группа создана',
        createdAt: stamp(),
        updatedAt: stamp()
      });
      closeGroupModal();
      if ($('wp23GroupName')) $('wp23GroupName').value = '';
      notify('Группа создана. Приглашённые друзья уже могут открыть её в Weather Pro.');
      await loadGroupList();
      await openGroupChat(ref.id);
    } catch (error) {
      console.error('[WeatherPro/V23] Create group:', error);
      if (status) status.textContent = 'Ошибка: ' + (error.code || error.message);
      notify('Не удалось создать группу: ' + (error.code || error.message), true);
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function loadGroupList() {
    const list = $('wp23GroupList');
    const uid = uidNow();
    if (!list) return;
    if (!uid || !fbDb) {
      list.innerHTML = '<div class="person-empty">Войдите, чтобы увидеть свои группы.</div>';
      return;
    }
    if (groupListBusy) return;
    groupListBusy = true;
    list.innerHTML = '<div class="person-empty">Загружаем группы…</div>';
    try {
      // Single-field array query: no composite index is required.
      const snap = await fbDb.collection('groupChats').where('members', 'array-contains', uid).get();
      if (uidNow() !== uid) return;
      const groups = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })).sort((a, b) => {
        const aTime = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : 0;
        const bTime = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : 0;
        return bTime - aTime;
      });
      list.replaceChildren();
      if (!groups.length) {
        const empty = document.createElement('div');
        empty.className = 'person-empty';
        empty.textContent = 'У вас пока нет групп. Создайте первую и пригласите друзей.';
        list.appendChild(empty);
        return;
      }
      groups.forEach(group => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'wp23-group-row';
        const avatar = document.createElement('span');
        avatar.className = 'wp23-group-list-avatar';
        setGroupAvatar(avatar, group.name);
        const copy = document.createElement('span');
        copy.className = 'wp23-group-row-copy';
        const title = document.createElement('strong');
        title.textContent = String(group.name || 'Группа');
        const preview = document.createElement('small');
        preview.textContent = `${String(group.lastMessage || 'Нет сообщений').slice(0, 100)} · ${Array.isArray(group.members) ? group.members.length : 0} участника`;
        copy.append(title, preview);
        const arrow = document.createElement('i');
        arrow.className = 'fa-solid fa-chevron-right';
        button.append(avatar, copy, arrow);
        button.addEventListener('click', () => openGroupChat(group.id));
        list.appendChild(button);
      });
    } catch (error) {
      console.error('[WeatherPro/V23] Group list:', error);
      list.innerHTML = `<div class="person-empty">Не удалось загрузить группы: ${esc(error.code || error.message)}</div>`;
    } finally { groupListBusy = false; }
  }

  async function openGroupChat(groupId) {
    const uid = uidNow();
    if (!uid || !groupId || !fbDb || openingGroup) return;
    openingGroup = true;
    try {
      const ref = fbDb.collection('groupChats').doc(String(groupId));
      const snapshot = await ref.get();
      if (!snapshot.exists) throw new Error('Группа не найдена.');
      const group = snapshot.data() || {};
      if (!Array.isArray(group.members) || !group.members.includes(uid)) throw new Error('У вас нет доступа к этой группе.');
      activeChatUnsubscribe?.();
      activeChatReadUnsubscribe?.();
      activeChatUnsubscribe = null;
      activeChatReadUnsubscribe = null;
      if (typeof wpPushSetChatPresence === 'function' && activeChatId && activeChatId !== groupId) {
        try { wpPushSetChatPresence(activeChatId, false); } catch (_) {}
      }
      activeChatId = String(groupId);
      activeChatOtherUid = null;
      activeChatOtherEmail = null;
      activeChatOtherEmailVerified = false;
      activeChatMessagesCache = [];
      activeChatOtherReadAt = null;
      activeChatOtherDeliveredAt = null;
      window.wp23SetChatCollection?.(activeChatId, 'groupChats');
      if (typeof window.wp16ResetChatHistory === 'function') window.wp16ResetChatHistory();
      const title = $('chatTitle');
      if (title) title.textContent = String(group.name || 'Групповой чат');
      const subtitle = $('chatSubtitle');
      if (subtitle) subtitle.textContent = `Групповой чат · ${group.members.length} участников`;
      setGroupAvatar(document.querySelector('.wp21-chat-peer-avatar'), group.name);
      const callActions = document.querySelector('.wp21-chat-actions');
      if (callActions) callActions.hidden = true;
      if ($('chatSearchInput')) $('chatSearchInput').value = '';
      if ($('chatMessages')) $('chatMessages').innerHTML = '<div class="person-empty">Загружаем сообщения группы…</div>';
      if ($('wp16LoadOlderChat')) $('wp16LoadOlderChat').hidden = true;
      if (typeof window.showPage === 'function') window.showPage('chat');
      activeChatUnsubscribe = ref.collection('messages').orderBy('createdAt', 'asc').limitToLast(200).onSnapshot(messageSnapshot => {
        if (uidNow() !== uid || activeChatId !== String(groupId)) return;
        activeChatMessagesCache = messageSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        window.renderChatMessages?.();
      }, error => {
        console.error('[WeatherPro/V23] Group messages:', error);
        if ($('chatMessages')) $('chatMessages').textContent = 'Не удалось загрузить сообщения группы: ' + (error.code || error.message);
      });
      window.wp23LoadPinnedMessage?.(String(groupId));
      document.body.classList.add('wp21-chat-open');
    } catch (error) {
      console.error('[WeatherPro/V23] Open group:', error);
      notify('Не удалось открыть группу: ' + (error.code || error.message), true);
    } finally { openingGroup = false; }
  }

  function bind() {
    $('wp23GroupCreateButton')?.addEventListener('click', openGroupCreator);
    $('wp23GroupModalClose')?.addEventListener('click', closeGroupModal);
    $('wp23GroupModalBackdrop')?.addEventListener('click', event => { if (event.target === event.currentTarget) closeGroupModal(); });
    $('wp23GroupCreateForm')?.addEventListener('submit', createGroup);
    $('wp23GroupRefresh')?.addEventListener('click', loadGroupList);
    $('wp23GroupModal')?.addEventListener('keydown', event => { if (event.key === 'Escape') closeGroupModal(); });
    const originalShowPage = window.showPage;
    if (typeof originalShowPage === 'function' && !originalShowPage.__wp23GroupsWrapped) {
      const wrapped = function (id) {
        const result = originalShowPage.apply(this, arguments);
        if (id === 'people') loadGroupList();
        return result;
      };
      wrapped.__wp23GroupsWrapped = true;
      window.showPage = wrapped;
    }
    fbAuth?.onAuthStateChanged?.(user => {
      if (user) loadGroupList();
      else if ($('wp23GroupList')) $('wp23GroupList').innerHTML = '<div class="person-empty">Войдите, чтобы увидеть свои группы.</div>';
    });
  }

  window.wp23OpenGroupCreator = openGroupCreator;
  window.wp23CreateGroup = createGroup;
  window.wp23LoadGroups = loadGroupList;
  window.wp23OpenGroupChat = openGroupChat;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
