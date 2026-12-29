import { MongoClient, ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Razorpay from 'razorpay';
import crypto from 'node:crypto';

let clientPromise;
async function db(){
  if(!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not configured');
  if(!clientPromise){ const c=new MongoClient(process.env.MONGODB_URI); clientPromise=c.connect(); }
  const c=await clientPromise; return c.db(process.env.MONGODB_DB || 'BeeHappy');
}
const json=(res,status,data)=>res.status(status).json(data);
async function body(req){ if(req.body && typeof req.body==='object') return req.body; let s=''; for await(const x of req)s+=x; return s?JSON.parse(s):{}; }
function auth(req){ const h=req.headers.authorization||''; const token=h.startsWith('Bearer ')?h.slice(7):''; if(!token||!process.env.JWT_SECRET) throw new Error('Unauthorized'); return jwt.verify(token,process.env.JWT_SECRET); }
function admin(req){const u=auth(req); if(u.role!=='admin') throw new Error('Forbidden'); return u;}
export default async function handler(req,res){
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization, Razorpay-Signature');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,OPTIONS');
  if(req.method==='OPTIONS') return res.status(204).end();
  const path=(req.url||'/').split('?')[0].replace(/\/$/,'');
  try {
    const data=await body(req);
    if(path==='/api/health') return json(res,200,{ok:true,service:'Bee-Happy API'});
    if(path==='/api/products' && req.method==='GET') { const d=await db(); return json(res,200,await d.collection('products').find({active:{$ne:false}}).sort({name:1}).toArray()); }
    if(path==='/api/checkout/create-order' && req.method==='POST') {
      if(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET) return json(res,503,{error:'Online payments are not configured yet.'});
      if(!Array.isArray(data.items)||!data.items.length) return json(res,400,{error:'Cart is empty'});
      const d=await db(); let total=0; const items=[];
      for(const it of data.items){ const p=await d.collection('products').findOne({_id:new ObjectId(it.productId),active:{$ne:false}}); const qty=Math.max(1,Math.min(20,Number(it.quantity)||1)); if(!p) return json(res,400,{error:'A product is unavailable'}); total+=Number(p.price)*qty; items.push({productId:p._id,name:p.name,price:p.price,quantity:qty}); }
      const rp=new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET});
      const order=await rp.orders.create({amount:Math.round(total*100),currency:'INR',receipt:'bh_'+Date.now()});
      await d.collection('orders').insertOne({razorpayOrderId:order.id,items,total,status:'payment_pending',customer:data.customer||{},createdAt:new Date()});
      return json(res,200,{orderId:order.id,amount:order.amount,currency:order.currency,keyId:process.env.RAZORPAY_KEY_ID});
    }
    if(path==='/api/checkout/verify' && req.method==='POST') {
      const secret=process.env.RAZORPAY_KEY_SECRET; if(!secret) return json(res,503,{error:'Payment gateway is not configured'});
      const expected=crypto.createHmac('sha256',secret).update(`${data.razorpay_order_id}|${data.razorpay_payment_id}`).digest('hex');
      if(expected!==data.razorpay_signature) return json(res,400,{error:'Payment signature verification failed'});
      const d=await db(); await d.collection('orders').updateOne({razorpayOrderId:data.razorpay_order_id},{$set:{status:'paid',razorpayPaymentId:data.razorpay_payment_id,paidAt:new Date()}});
      return json(res,200,{ok:true,message:'Payment verified'});
    }
    if(path==='/api/admin/login' && req.method==='POST') {
      const d=await db(); const u=await d.collection('admins').findOne({email:String(data.email||'').toLowerCase()});
      if(!u||!await bcrypt.compare(String(data.password||''),u.passwordHash)) return json(res,401,{error:'Invalid credentials'});
      return json(res,200,{token:jwt.sign({sub:String(u._id),role:'admin'},process.env.JWT_SECRET,{expiresIn:'8h'})});
    }
    if(path==='/api/admin/products' && req.method==='GET'){admin(req);const d=await db();return json(res,200,await d.collection('products').find().sort({createdAt:-1}).toArray());}
    if(path==='/api/admin/products' && req.method==='POST'){admin(req);const d=await db();const p={name:String(data.name||'').trim(),description:String(data.description||''),price:Number(data.price),image:String(data.image||''),active:data.active!==false,createdAt:new Date()};if(!p.name||!Number.isFinite(p.price)||p.price<1)return json(res,400,{error:'Valid name and price required'});const r=await d.collection('products').insertOne(p);return json(res,201,{...p,_id:r.insertedId});}
    if(path==='/api/admin/orders' && req.method==='GET'){admin(req);const d=await db();return json(res,200,await d.collection('orders').find().sort({createdAt:-1}).limit(200).toArray());}
    return json(res,404,{error:'Not found'});
  } catch(e){ const status=e.message==='Unauthorized'?401:e.message==='Forbidden'?403:500; return json(res,status,{error:status===500?'Server error':e.message}); }
}
