(() => {
"use strict";
const $ = s => document.querySelector(s);
const config = window.SUPABASE_CONFIG || {};
const configured = config.url && config.anonKey &&
  !config.url.includes("PASTE_") && !config.anonKey.includes("PASTE_");
const supabase = configured ? window.supabase.createClient(config.url, config.anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;
let products=[], cart=[], user=null, activeCat="الكل", search="", isAdmin=false;
const categories=()=>["الكل",...new Set(products.map(p=>p.category).filter(Boolean))];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>Number(n).toLocaleString("fr-MA",{minimumFractionDigits:2,maximumFractionDigits:2})+" MAD";
function toast(s){const t=$("#toast");t.textContent=s;t.classList.remove("hidden");setTimeout(()=>t.classList.add("hidden"),2800)}
function modal(html){$("#modalRoot").innerHTML=`<div class="modal-bg" id="modalBg"><div class="modal">${html}</div></div>`;$("#modalBg").addEventListener("click",e=>{if(e.target.id==="modalBg")closeModal()})}
function closeModal(){$("#modalRoot").innerHTML=""}
function requireClient(){if(!supabase){toast("خصك تكمل إعداد config.js أولا");return false}return true}
async function refreshSession(){if(!supabase)return;const {data,error}=await supabase.auth.getSession();if(error)toast("تعذر قراءة جلسة الحساب");user=data.session?.user||null;isAdmin=user?.app_metadata?.role==="admin";updateAuthUI()}
function updateAuthUI(){$("#authStatus").textContent=user?`مرحبا ${user.email}`:"غير مسجل الدخول";$("#accountBtn").textContent=user?"👤 حسابي":"👤 الدخول";$("#adminPanel").classList.toggle("hidden",!isAdmin)}
async function loadProducts(){if(!supabase){$("#productGrid").innerHTML='<div class="empty">قبل التشغيل، افتح README واتبع خطوات إعداد Supabase.</div>';return}
 const {data,error}=await supabase.from("products").select("id,name,description,price,category,image_url,stock,created_at").eq("is_active",true).order("created_at",{ascending:false});
 if(error){$("#productGrid").innerHTML='<div class="empty">تعذر تحميل المنتجات. تأكد من تنفيذ ملف supabase.sql.</div>';console.error(error);return}
 products=data||[];render()}
function render(){const cats=categories();if(!cats.includes(activeCat))activeCat="الكل";
 $("#filters").innerHTML=cats.map(c=>`<button class="${c===activeCat?"active":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
 let list=products.filter(p=>(activeCat==="الكل"||p.category===activeCat)&&(`${p.name} ${p.description||""} ${p.category}`).toLowerCase().includes(search.toLowerCase()));
 const sort=$("#sortSelect").value;if(sort==="low")list.sort((a,b)=>Number(a.price)-Number(b.price));if(sort==="high")list.sort((a,b)=>Number(b.price)-Number(a.price));
 $("#productCount").textContent=`${products.length} منتج`;
 $("#productGrid").innerHTML=list.length?list.map(p=>`<article class="product"><div class="photo">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" referrerpolicy="no-referrer">`:"<span>📦</span>"}</div><div class="product-body"><h3>${esc(p.name)}</h3><div class="muted">${esc(p.category)}</div><div class="muted">${esc(p.description||"")}</div><div class="price">${money(p.price)}</div><div class="product-actions"><button data-add="${p.id}" ${Number(p.stock)<=0?"disabled":""}>${Number(p.stock)<=0?"نفد المخزون":"أضف للسلة"}</button><button class="secondary" data-view="${p.id}">التفاصيل</button></div></div></article>`).join(""):'<div class="empty">ما كاين حتى منتج مطابق للبحث.</div>';
 $("#cartCount").textContent=cart.reduce((n,x)=>n+x.qty,0);if(isAdmin)renderAdminProducts()}
$("#filters").addEventListener("click",e=>{if(e.target.dataset.cat){activeCat=e.target.dataset.cat;render()}});
$("#productGrid").addEventListener("click",e=>{const id=e.target.dataset.add||e.target.dataset.view;if(!id)return;const p=products.find(x=>x.id===id);if(e.target.dataset.add)addToCart(id);else showProduct(p)});
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();search=$("#searchInput").value;render()});$("#sortSelect").onchange=render;
function addToCart(id){const p=products.find(x=>x.id===id);if(!p)return;if(Number(p.stock)<=0){toast("هذا المنتج غير متوفر حاليا");return}const row=cart.find(x=>x.id===id);if(row){if(row.qty>=Number(p.stock)){toast("وصلت للكمية المتوفرة فالمخزون");return}row.qty++}else cart.push({id,qty:1});render();toast("تزاد المنتج للسلة")}
function showProduct(p){modal(`<div class="modal-head"><h2>${esc(p.name)}</h2><button class="close" onclick="window.closeModal()">✕</button></div>${p.image_url?`<div class="photo" style="margin:15px 0;border-radius:12px"><img src="${esc(p.image_url)}" alt="${esc(p.name)}"></div>`:""}<p>${esc(p.description||"لا يوجد وصف")}</p><p class="price">${money(p.price)}</p><p class="muted">${esc(p.category)}</p><button onclick="window.addToCart('${p.id}')">أضف للسلة</button>`)}
window.closeModal=closeModal;window.addToCart=addToCart;
$("#cartBtn").onclick=()=>{if(!cart.length){modal('<div class="modal-head"><h2>السلة</h2><button class="close" onclick="window.closeModal()">✕</button></div><p class="empty">السلة فارغة.</p>');return}
 const lines=cart.map(x=>{const p=products.find(y=>y.id===x.id);return p?`<div class="cartline"><div>${esc(p.name)}<small>${money(p.price)} × ${x.qty}</small></div><div><b>${money(p.price*x.qty)}</b><button class="danger" onclick="window.removeCart('${p.id}')">حذف</button></div></div>`:""}).join("");
 const total=cart.reduce((s,x)=>s+Number(products.find(p=>p.id===x.id)?.price||0)*x.qty,0);
 modal(`<div class="modal-head"><h2>🛒 سلة المشتريات</h2><button class="close" onclick="window.closeModal()">✕</button></div>${lines}<h3>المجموع: ${money(total)}</h3><button onclick="window.checkout()">إرسال الطلب</button><p class="small">لا يوجد دفع إلكتروني في هذه النسخة. الإدارة ستتلقى الطلب في لوحة التحكم.</p>`)}
window.removeCart=id=>{cart=cart.filter(x=>x.id!==id);render();closeModal();$("#cartBtn").click()};
window.checkout=async()=>{if(!requireClient())return;if(!user){closeModal();$("#accountBtn").click();toast("سجل الدخول أولا");return}
 const {data,error}=await supabase.rpc("create_order",{items:cart.map(x=>({product_id:x.id,quantity:x.qty}))});
 if(error){console.error(error);toast("ما قدرناش نسجلو الطلب: "+error.message);return}
 cart=[];render();closeModal();toast("تسجل الطلب بنجاح");};
$("#accountBtn").onclick=()=>{if(!requireClient())return;renderAccount()};
function renderAccount(){if(user){modal(`<div class="modal-head"><h2>حسابي</h2><button class="close" onclick="window.closeModal()">✕</button></div><p>${esc(user.email)}</p><p class="muted">${isAdmin?"مدير المتجر":"زبون"}</p><button onclick="window.openOrders()">طلباتي</button>${isAdmin?'<button class="secondary" onclick="window.openAdmin()">لوحة الإدارة</button>':''}<button class="danger" onclick="window.signOut()">تسجيل الخروج</button>`);return}
 modal(`<div class="modal-head"><h2>الدخول أو إنشاء حساب</h2><button class="close" onclick="window.closeModal()">✕</button></div><form id="authForm"><label class="field">البريد الإلكتروني<input id="authEmail" type="email" autocomplete="email" required maxlength="254"></label><label class="field">كلمة المرور<input id="authPassword" type="password" autocomplete="current-password" minlength="8" required></label><div class="product-actions"><button type="submit">تسجيل الدخول</button><button type="button" class="secondary" id="signupBtn">إنشاء حساب</button></div></form><p class="small">استعمل كلمة مرور قوية ولا تشاركها مع أي شخص.</p>`);
 $("#authForm").onsubmit=e=>{e.preventDefault();auth("login")};$("#signupBtn").onclick=()=>auth("signup")}
async function auth(mode){const email=$("#authEmail").value.trim(),password=$("#authPassword").value;if(password.length<8){toast("كلمة المرور خاصها تكون 8 أحرف على الأقل");return}
 const result=mode==="signup"?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});
 if(result.error){toast(result.error.message);return}
 if(mode==="signup"&&!result.data.session){closeModal();toast("تفقد بريدك لتأكيد الحساب، إذا كان تأكيد البريد مفعلا.");return}
 user=result.data.user||null;isAdmin=user?.app_metadata?.role==="admin";updateAuthUI();closeModal();toast(mode==="signup"?"تم إنشاء الحساب":"مرحبا بعودتك")}
window.signOut=async()=>{const {error}=await supabase.auth.signOut();if(error){toast(error.message);return}user=null;isAdmin=false;updateAuthUI();closeModal();toast("تم تسجيل الخروج")};
window.openAdmin=()=>{if(!isAdmin){toast("غير مسموح");return}closeModal();$("#adminPanel").classList.remove("hidden");$("#adminPanel").scrollIntoView({behavior:"smooth"});loadAdminOrders()};
window.openOrders=async()=>{closeModal();if(!user){toast("سجل الدخول أولا");return}const {data,error}=await supabase.from("orders").select("id,status,total_amount,created_at,order_items(product_name,quantity,unit_price)").order("created_at",{ascending:false});if(error){toast(error.message);return}
 $("#ordersList").innerHTML=data?.length?data.map(o=>`<div class="cartline"><div><b>طلب #${o.id}</b><small>${new Date(o.created_at).toLocaleString("ar-MA")} — ${esc(o.status)}</small><small>${(o.order_items||[]).map(i=>`${esc(i.product_name)} × ${i.quantity}`).join("، ")}</small></div><b>${money(o.total_amount)}</b></div>`).join(""):'<p class="muted">ما عندك حتى طلب.</p>';
 $("#ordersPanel").classList.remove("hidden");$("#ordersPanel").scrollIntoView({behavior:"smooth"})};
$("#closeOrders").onclick=()=>$("#ordersPanel").classList.add("hidden");$("#closeAccount").onclick=()=>$("#accountPanel").classList.add("hidden");$("#closeAdmin").onclick=()=>$("#adminPanel").classList.add("hidden");
$("#productForm").onsubmit=async e=>{
 e.preventDefault();if(!isAdmin)return toast("غير مسموح");
 const file=$("#pImageFile").files[0];let imageUrl=$("#pImage").value.trim()||null;
 if(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){toast("الصورة خاصها تكون JPG أو PNG أو WEBP وأقل من 5MB");return}
  const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const path=`${Date.now()}-${safeName}`;
  const uploaded=await supabase.storage.from("products").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
  if(uploaded.error){toast("تعذر رفع الصورة: "+uploaded.error.message);return}
  imageUrl=supabase.storage.from("products").getPublicUrl(path).data.publicUrl;
 }
 const row={name:$("#pName").value.trim(),price:Number($("#pPrice").value),category:$("#pCategory").value.trim(),image_url:imageUrl,description:$("#pDesc").value.trim(),stock:Math.max(0,Number($("#pStock").value)||0),is_active:true};
 const {error}=await supabase.from("products").insert(row);if(error){toast(error.message);return}e.target.reset();$("#pStock").value=10;toast("تزاد المنتج بنجاح");await loadProducts();renderAdminProducts()
};
async function renderAdminProducts(){if(!isAdmin)return;const {data,error}=await supabase.from("products").select("id,name,price,stock,is_active").order("created_at",{ascending:false});$("#adminProducts").innerHTML=error?esc(error.message):data?.length?`<table class="admin-table"><tr><th>المنتج</th><th>الثمن</th><th>المخزون</th><th>الحالة</th><th>إجراء</th></tr>${data.map(p=>`<tr><td>${esc(p.name)}</td><td>${money(p.price)}</td><td>${Number(p.stock)||0}</td><td>${p.is_active?"ظاهر":"مخفي"}</td><td><button class="secondary" onclick="window.toggleProduct('${p.id}',${!p.is_active})">${p.is_active?"إخفاء":"إظهار"}</button> <button class="danger" onclick="window.deleteProduct('${p.id}')">مسح</button></td></tr>`).join("")}</table>`:'<p class="muted">لا توجد منتجات.</p>'}
window.toggleProduct=async(id,value)=>{if(!isAdmin)return;const {error}=await supabase.from("products").update({is_active:value}).eq("id",id);if(error)toast(error.message);else{toast("تحدث المنتج");await loadProducts()}};
window.deleteProduct=async id=>{if(!isAdmin||!confirm("متأكد من مسح المنتج؟"))return;const {error}=await supabase.from("products").delete().eq("id",id);if(error)toast(error.message);else{toast("تم مسح المنتج");await loadProducts()}};
async function loadAdminOrders(){
 if(!isAdmin)return;
 const {data,error}=await supabase.from("orders").select("id,status,total_amount,created_at,profiles(email),order_items(product_name,quantity,unit_price)").order("created_at",{ascending:false}).limit(100);
 $("#adminOrders").innerHTML=error?`<p class="muted">${esc(error.message)}</p>`:data?.length?data.map(o=>`<div class="cartline"><div><b>طلب #${o.id}</b><small>${esc(o.profiles?.email||"زبون")} — ${new Date(o.created_at).toLocaleString("ar-MA")}</small><small>${(o.order_items||[]).map(i=>`${esc(i.product_name)} × ${i.quantity}`).join("، ")}</small><label class="small">حالة الطلب: <select onchange="window.updateOrderStatus('${o.id}',this.value)"><option value="new" ${o.status==="new"?"selected":""}>جديد</option><option value="processing" ${o.status==="processing"?"selected":""}>قيد المعالجة</option><option value="shipped" ${o.status==="shipped"?"selected":""}>تم الشحن</option><option value="completed" ${o.status==="completed"?"selected":""}>مكتمل</option><option value="cancelled" ${o.status==="cancelled"?"selected":""}>ملغى</option></select></label></div><b>${money(o.total_amount)}</b></div>`).join(""):'<p class="muted">لا توجد طلبات.</p>';
}
window.updateOrderStatus=async(id,status)=>{
 if(!isAdmin)return;
 if(!["new","processing","shipped","completed","cancelled"].includes(status))return;
 const {error}=await supabase.from("orders").update({status}).eq("id",id);
 if(error)toast(error.message);else{toast("تحدثت حالة الطلب");await loadAdminOrders()}
};
$("#themeBtn").onclick=()=>{document.body.classList.toggle("dark");localStorage.setItem("soui_dark",document.body.classList.contains("dark"))};if(localStorage.getItem("soui_dark")==="true")document.body.classList.add("dark");
supabase?.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;isAdmin=user?.app_metadata?.role==="admin";updateAuthUI()});
(async()=>{await refreshSession();await loadProducts()})();
})();