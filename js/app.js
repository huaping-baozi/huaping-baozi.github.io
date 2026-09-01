import { callCloud } from './sdk.js'

/* ============ 站点配置 ============ */
const BRAND = {
  name: '华平老面包子',
  slogan: '老面发酵 · 品质鲜肉 · 手工现做 · 每日现蒸',
  phone: '18070013259',
  // 门店（下单时可选，传 storeName 给后端）
  stores: [
    { id: 'ouzhoujie', name: '欧洲街店', address: '鹰潭市月湖区四海东路22号附21-22号' },
    { id: 'hengda', name: '恒大店', address: '鹰潭市信江新区恒大二期北门东侧' }
  ],
  hours: '06:00 - 12:00 下午休息 16:00 - 20:00'
}

// 配送费（与云函数 createWebOrder 保持一致，单位：元）
const DELIVERY_ZONES = [
  { key: 'city', label: '市区', fee: 3 },
  { key: 'suburb_near', label: '郊区（近）', fee: 5 },
  { key: 'suburb_far', label: '郊区（远）', fee: 10 }
]

/* ============ 全局状态 ============ */
const state = {
  categories: [],
  products: [],
  cart: {},          // { productId: { product, specName, price, qty } }
  activeCat: 'all'
}

/* ============ 工具 ============ */
const $ = sel => document.querySelector(sel)
const fmtYuan = fen => (fen / 100).toFixed(2)
const money = yuan => '¥' + Number(yuan).toFixed(2)

/* ============ 初始化 ============ */

/** 本地 fallback 商品数据（云函数不可用时展示完整 UI，部署 CloudBase 后自动走真实数据） */
const FALLBACK_DATA = {
  categories: [
    { _id: 'c1', name: '包子类', sort: 1 },
    { _id: 'c2', name: '馒头/花卷', sort: 2 },
    { _id: 'c3', name: '饮品', sort: 3 }
  ],
  products: [
    { _id: 'p1', name: '鲜肉包', price: 2, image: '', categoryId: 'c1', status: 1, desc: '老面发酵·品质鲜肉' },
    { _id: 'p2', name: '三鲜包', price: 2.5, image: '', categoryId: 'c1', status: 1, desc: '鲜肉·鸡蛋·木耳' },
    { _id: 'p3', name: '芝麻包', price: 2, image: '', categoryId: 'c1', status: 1, desc: '香浓芝麻馅' },
    { _id: 'p4', name: '豆沙包', price: 2, image: '', categoryId: 'c1', status: 1, desc: '手工红豆沙' },
    { _id: 'p5', name: '肉沫酸豆角包', price: 2.5, image: '', categoryId: 'c1', status: 1, desc: '酸辣开胃' },
    { _id: 'p6', name: '香菇青菜包', price: 2, image: '', categoryId: 'c1', status: 1, desc: '新鲜时蔬' },
    { _id: 'p7', name: '白馒头', price: 1, image: '', categoryId: 'c2', status: 1, desc: '松软白馒头' },
    { _id: 'p8', name: '红糖馒头', price: 2, image: '', categoryId: 'c2', status: 1, desc: '手工红糖' },
    { _id: 'p9', name: '花卷', price: 2, image: '', categoryId: 'c2', status: 1, desc: '葱花椒盐' },
    { _id: 'p10', name: '豆浆', price: 3, image: '', categoryId: 'c3', status: 1, desc: '现磨豆浆' },
    { _id: 'p11', name: '牛奶', price: 4, image: '', categoryId: 'c3', status: 1, desc: '纯牛奶' }
  ]
}

async function init() {
  renderBrand()
  bindStaticEvents()
  try {
    const data = await callCloud('getProducts')
    state.categories = data.categories || []
    state.products = data.products || []
    console.log('[website] 云端菜单加载成功，共', state.products.length, '件商品')
  } catch (e) {
    console.warn('[website] 云函数调用失败，使用本地示例数据:', e?.message || e)
    state.categories = FALLBACK_DATA.categories
    state.products = FALLBACK_DATA.products
  }
  renderCategories()
  renderMenu()
}

/* ============ 品牌展示 ============ */
function renderBrand() {
  $('#brand-slogan').textContent = BRAND.slogan
  $('#brand-phone').textContent = BRAND.phone
  $('#brand-hours').textContent = BRAND.hours
}

/* ============ 分类 ============ */
function renderCategories() {
  const cats = [{ _id: 'all', name: '全部' }, ...state.categories]
  $('#cat-nav').innerHTML = cats.map(c =>
    `<div class="cat ${c._id === state.activeCat ? 'active' : ''}" data-id="${c._id}">${c.name}</div>`
  ).join('')
  $('#cat-nav').querySelectorAll('.cat').forEach(el => {
    el.addEventListener('click', () => {
      state.activeCat = el.dataset.id
      renderCategories()
      renderMenu()
    })
  })
}

/* ============ 菜单 ============ */
function renderMenu() {
  const list = state.activeCat === 'all'
    ? state.products
    : state.products.filter(p => (p.categoryId || (p.category && p.category._id)) === state.activeCat)

  if (!list.length) {
    $('#menu').innerHTML = '<div class="empty">该分类暂无商品</div>'
    return
  }

  $('#menu').innerHTML = list.map(p => {
    const spec = (p.specs && p.specs[0]) || { name: '标准', price: p.price }
    const price = spec.price
    const img = (p.images && p.images[0]) ? p.images[0] : ''
    const qty = state.cart[p._id] ? state.cart[p._id].qty : 0
    return `
      <div class="card" id="card-${p._id}">
        <div class="card-img">${img ? `<img src="${img}" alt="${p.name}"/>` : '<div class="img-ph">🥟</div>'}</div>
        <div class="card-body">
          <div class="card-name">${p.name}</div>
          <div class="card-price">${money(price)}</div>
        </div>
        <div class="card-action">
          ${qty > 0
            ? `<div class="stepper">
                 <button class="step-btn" data-act="dec" data-id="${p._id}">−</button>
                 <span class="step-num">${qty}</span>
                 <button class="step-btn" data-act="inc" data-id="${p._id}">＋</button>
               </div>`
            : `<button class="add-btn" data-act="inc" data-id="${p._id}">加入</button>`}
        </div>
      </div>`
  }).join('')

  $('#menu').querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', () => changeQty(btn.dataset.id, btn.dataset.act === 'inc' ? 1 : -1))
  })
}

/* ============ 购物车 ============ */
function changeQty(productId, delta) {
  const product = state.products.find(p => p._id === productId)
  if (!product) return
  const spec = (product.specs && product.specs[0]) || { name: '标准', price: product.price }
  const cur = state.cart[productId]
  let qty = (cur ? cur.qty : 0) + delta
  if (qty <= 0) delete state.cart[productId]
  else state.cart[productId] = { product, specName: spec.name, price: spec.price, qty }
  renderMenu()
  renderCartBar()
  if ($('#cart-modal').classList.contains('show')) renderCartModal()
}

function cartCount() {
  return Object.values(state.cart).reduce((s, i) => s + i.qty, 0)
}
function cartTotalFen() {
  return Object.values(state.cart).reduce((s, i) => s + Math.round(i.price * 100) * i.qty, 0)
}

function renderCartBar() {
  const count = cartCount()
  const bar = $('#cart-bar')
  if (count === 0) {
    bar.classList.remove('show')
    return
  }
  bar.classList.add('show')
  $('#cart-count').textContent = count
  $('#cart-total').textContent = money(cartTotalFen() / 100)
}

function renderCartModal() {
  const items = Object.values(state.cart)
  if (!items.length) {
    $('#cart-modal').classList.remove('show')
    renderCartBar()
    return
  }
  $('#cart-list').innerHTML = items.map(i => `
    <div class="citem">
      <div class="citem-info">
        <div class="citem-name">${i.product.name}</div>
        <div class="citem-price">${money(i.price)}</div>
      </div>
      <div class="stepper">
        <button class="step-btn" data-act="dec" data-id="${i.product._id}">−</button>
        <span class="step-num">${i.qty}</span>
        <button class="step-btn" data-act="inc" data-id="${i.product._id}">＋</button>
      </div>
    </div>`).join('')
  $('#cart-list').querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', () => changeQty(btn.dataset.id, btn.dataset.act === 'inc' ? 1 : -1))
  })
  $('#cart-modal-total').textContent = money(cartTotalFen() / 100)
}

/* ============ 结算 ============ */
function openCheckout() {
  if (!cartCount()) return
  // 默认门店
  const sel = $('#ck-store')
  if (!sel.options.length) {
    BRAND.stores.forEach((s, i) => {
      const o = document.createElement('option')
      o.value = s.id; o.textContent = s.name
      sel.appendChild(o)
    })
  }
  // 默认配送区域
  const zsel = $('#ck-zone')
  if (!zsel.options.length) {
    DELIVERY_ZONES.forEach(z => {
      const o = document.createElement('option')
      o.value = z.key; o.textContent = `${z.label}（¥${z.fee}）`
      zsel.appendChild(o)
    })
  }
  $('#cart-modal').classList.remove('show')
  $('#checkout-modal').classList.add('show')
  recalcCheckout()
}

function recalcCheckout() {
  const type = document.querySelector('input[name="ck-type"]:checked').value
  const goodsFen = cartTotalFen()
  // 满减（与服务端一致：这里仅展示，最终以服务端为准）
  let discountFen = 0
  if (type === 'delivery') {
    const zone = DELIVERY_ZONES.find(z => z.key === $('#ck-zone').value) || DELIVERY_ZONES[0]
    $('#zone-wrap').style.display = ''
    $('#addr-wrap').style.display = ''
    var feeFen = zone.fee * 100
  } else {
    $('#zone-wrap').style.display = 'none'
    $('#addr-wrap').style.display = 'none'
    var feeFen = 0
  }
  const totalFen = Math.max(0, goodsFen - discountFen) + feeFen
  $('#ck-goods').textContent = money(goodsFen / 100)
  $('#ck-fee').textContent = money(feeFen / 100)
  $('#ck-total').textContent = money(totalFen / 100)
  $('#ck-total-fen').value = totalFen
  $('#ck-fee-fen').value = feeFen
}

async function submitOrder() {
  const type = document.querySelector('input[name="ck-type"]:checked').value
  const storeId = $('#ck-store').value
  const store = BRAND.stores.find(s => s.id === storeId) || BRAND.stores[0]
  const items = Object.values(state.cart).map(i => ({
    productId: i.product._id,
    specName: i.specName,
    price: i.price,
    quantity: i.qty
  }))
  const payload = {
    items,
    deliveryType: type,
    diningType: 'takeout',
    storeId: store.id,
    storeName: store.name,
    remark: $('#ck-remark').value || '',
    mock: true
  }
  if (type === 'delivery') {
    const name = $('#ck-name').value.trim()
    const phone = $('#ck-phone').value.trim()
    const address = $('#ck-address').value.trim()
    if (!name || !/^1\d{10}$/.test(phone) || !address) {
      alert('请填写完整的收货信息（姓名、手机号、地址）')
      return
    }
    payload.deliveryZone = $('#ck-zone').value
    payload.deliveryFeeFen = Number($('#ck-fee-fen').value)
    payload.receiverName = name
    payload.receiverPhone = phone
    payload.receiverAddress = address
  }

  const btn = $('#ck-submit')
  btn.disabled = true
  btn.textContent = '提交中...'
  try {
    const res = await callCloud('createWebOrder', payload)
    $('#checkout-modal').classList.remove('show')
    showSuccess(res)
    state.cart = {}
    renderMenu()
    renderCartBar()
  } catch (e) {
    alert('下单失败：' + e.message)
  } finally {
    btn.disabled = false
    btn.textContent = '提交订单'
  }
}

function showSuccess(res) {
  $('#ok-order').textContent = res.orderNo || '-'
  $('#ok-code').textContent = res.pickupCode || '-'
  $('#success-modal').classList.add('show')
}

/* ============ 事件绑定 ============ */
function bindStaticEvents() {
  $('#cart-bar').addEventListener('click', () => {
    renderCartModal()
    $('#cart-modal').classList.add('show')
  })
  $('#cart-close').addEventListener('click', () => $('#cart-modal').classList.remove('show'))
  $('#cart-goto').addEventListener('click', openCheckout)
  $('#ck-close').addEventListener('click', () => $('#checkout-modal').classList.remove('show'))
  $('#ck-cancel').addEventListener('click', () => $('#checkout-modal').classList.remove('show'))
  document.querySelectorAll('input[name="ck-type"]').forEach(r => r.addEventListener('change', recalcCheckout))
  $('#ck-zone').addEventListener('change', recalcCheckout)
  $('#ck-submit').addEventListener('click', submitOrder)
  $('#ok-close').addEventListener('click', () => $('#success-modal').classList.remove('show'))
  // 点击遮罩关闭
  document.querySelectorAll('.mask').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('show') })
  })
  // 拨打电话
  $('#brand-phone').addEventListener('click', () => { location.href = 'tel:' + BRAND.phone })
}

/* ============ 启动 ============ */
document.addEventListener('DOMContentLoaded', init)
