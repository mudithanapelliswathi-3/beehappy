import { MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';
const { MONGODB_URI, MONGODB_DB='BeeHappy', ADMIN_EMAIL, ADMIN_PASSWORD }=process.env;
if(!MONGODB_URI||!ADMIN_EMAIL||!ADMIN_PASSWORD){console.error('Set MONGODB_URI, ADMIN_EMAIL and ADMIN_PASSWORD before running.');process.exit(1)}
if(ADMIN_PASSWORD.length<12){console.error('Use an admin password of at least 12 characters.');process.exit(1)}
const client=new MongoClient(MONGODB_URI);
try{await client.connect();const db=client.db(MONGODB_DB);const passwordHash=await bcrypt.hash(ADMIN_PASSWORD,12);await db.collection('admins').updateOne({email:ADMIN_EMAIL.toLowerCase()},{ $set:{email:ADMIN_EMAIL.toLowerCase(),passwordHash,updatedAt:new Date()},$setOnInsert:{createdAt:new Date()}},{upsert:true});console.log('Admin account created/updated. Keep credentials private.')}finally{await client.close()}
