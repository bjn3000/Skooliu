import {randomUUID} from 'node:crypto';
import {actorFor,requireRole} from '../core/access.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError} from '../core/errors.mjs';

export const memoWelcome={
 code:'personal-memos-introduction-v1',
 title:'جديد في المنصة: المذكرة الشخصية ومذكرات الزملاء',
 body:`الزملاء الأعزاء،
أضفنا لكم «مذكرتي» لتسجيل المهام والملاحظات ومتابعتها داخل منصة المدرسة، على الجوال والكمبيوتر.

كيف تبدأ؟
١. اضغط أيقونة المذكرة بجانب علامة الاستفهام أعلى الصفحة.
٢. اضغط «＋ مذكرة جديدة»، ثم اكتب العنوان والتفاصيل.
٣. اختر «مذكرة شخصية — لي فقط» لملاحظاتك الخاصة، أو اختر زميلًا من حسابات الفرع الحالي لإرسال ملاحظة إليه، ثم اضغط «حفظ المذكرة» أو «إرسال المذكرة».

ما الإمكانيات المتاحة؟
• تحديد تاريخ ووقت للتذكير بالمهمة، مثل مراجعة شهادة طالب أو استكمال رصد مادة.
• ظهور عدد المذكرات غير المنجزة بجانب الأيقونة، وتنبيه عند حلول الموعد، مع تأجيل التذكير عشر دقائق.
• أقسام واضحة: الشخصية، الواردة، المرسلة، والمنجزة. اضغط عنوان المذكرة لقراءة تفاصيلها.
• عند إنجاز المهمة، ضع علامة في مربع «تم الإنجاز»؛ يُحفظ تاريخ الإنجاز ويظهر للمرسل أيضًا.
• تعديل وحذف مذكراتك الشخصية. المذكرات الموجّهة يراها المرسل والمستلم فقط.

التنبيهات تعمل أثناء فتح المنصة، وتظهر المواعيد الفائتة عند الدخول مجددًا. يمكنك اختيار «تفعيل إشعارات الجهاز» إذا كان متصفحك يدعمها. هذه رسائل داخل المنصة، وليست رسائل SMS أو واتساب.

المذكرة للتذكير والتواصل؛ إرسالها أو تحديد إنجازها لا يُدخل درجات ولا يعتمد طلبًا ولا يغيّر بيانات طالب. نفّذ المهمة من شاشتها المعتادة وبحسب صلاحيات حسابك.

بعد قراءة هذه الرسالة، يمكنك تحديد «تم الإنجاز» لتنتقل إلى المنجزة.
مع تحيات مدير النظام.`
};

// Internal delivery only: no caller-controlled sender or school is exposed over HTTP.
export function deliverMemoAnnouncements(db,userId){return transaction(db,()=>{
 const user=db.prepare("SELECT * FROM users WHERE id=? AND active=1 AND role NOT IN ('parent','platform_owner')").get(userId);
 if(!user?.school_id)return 0;
 const branch=db.prepare('SELECT id FROM branches WHERE school_id=? AND active=1 AND (? IS NULL OR id=?) ORDER BY number LIMIT 1').get(user.school_id,user.branch_id,user.branch_id);
 if(!branch)return 0;
 const announcements=db.prepare(`SELECT a.* FROM memo_announcements a JOIN users u ON u.id=a.sender_id
 WHERE a.school_id=? AND a.active=1 AND u.active=1 AND u.school_id=a.school_id AND u.role='school_admin' AND a.sender_id<>?`).all(user.school_id,userId);
 let count=0;const now=new Date().toISOString();
 const insert=db.prepare(`INSERT INTO personal_memos(id,school_id,branch_id,sender_id,recipient_id,title,body,created_at,updated_at,announcement_id)
 VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(announcement_id,recipient_id) WHERE announcement_id IS NOT NULL DO NOTHING`);
 for(const a of announcements)count+=Number(insert.run(randomUUID(),user.school_id,branch.id,a.sender_id,userId,a.title,a.body,now,now,a.id).changes);
 return count;
});}

export function enableMemoWelcome(db,adminId){return transaction(db,()=>{
 const actor=actorFor(db,adminId);requireRole(actor,['school_admin']);
 if(!actor.school_id)throw new DomainError('FORBIDDEN','حدد حساب مدير نظام المدرسة.');
 let campaign=db.prepare('SELECT * FROM memo_announcements WHERE school_id=? AND code=?').get(actor.school_id,memoWelcome.code);
 if(!campaign){
  const id=randomUUID(),now=new Date().toISOString();
  db.prepare('INSERT INTO memo_announcements(id,school_id,sender_id,code,title,body,created_at) VALUES(?,?,?,?,?,?,?)').run(id,actor.school_id,actor.id,memoWelcome.code,memoWelcome.title,memoWelcome.body,now);
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),actor.school_id,null,actor.id,'memos.welcome.enabled',id,JSON.stringify({code:memoWelcome.code,futureEmployees:true}),now);
  campaign={id};
 }
 const users=db.prepare("SELECT id FROM users WHERE school_id=? AND active=1 AND role NOT IN ('parent','platform_owner') AND id<>?").all(actor.school_id,actor.id);
 let delivered=0;for(const u of users)delivered+=deliverMemoAnnouncements(db,u.id);
 const total=db.prepare('SELECT COUNT(*) n FROM personal_memos WHERE announcement_id=?').get(campaign.id).n;
 return {delivered,total,eligible:users.length,campaignId:campaign.id};
});}
