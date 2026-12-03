const ActivityLog = require('../models/ActivityLog');
const {roster,isReception} = require('../services/doctorRoster');

exports.getActivityStream = async (req,res,next) => {
  try {
    const {role,category,action,search} = req.query;
    const clauses = [];
    if (isReception(req.user)) {
      const doctors = await roster(req.user);
      clauses.push({$or:[{userRole:'Admin',userId:req.user._id},{userRole:'Doctor',userId:{$in:doctors.map(d=>d.userId._id)}}]});
    }
    if (role && role !== 'All') clauses.push({userRole:String(role)});
    if (category && category !== 'All') clauses.push({category:String(category)});
    if (action && action !== 'All') clauses.push({action:String(action)});
    if (typeof search === 'string' && search.trim()) {
      const term = search.trim().slice(0,100).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      clauses.push({$or:['userName','description','action'].map(key=>({[key]:{$regex:term,$options:'i'}}))});
    }
    const filter = clauses.length ? {$and:clauses} : {};
    const limit = Math.max(1,Math.min(parseInt(req.query.limit,10)||25,100));
    const page = Math.max(1,parseInt(req.query.page,10)||1);
    const [logs,counts] = await Promise.all([
      ActivityLog.find(filter).select('-ipAddress').sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),
      ActivityLog.aggregate([{$match:filter},{$group:{_id:'$category',count:{$sum:1}}}]),
    ]);
    const totals = Object.fromEntries(counts.map(x=>[x._id,x.count]));
    const total = counts.reduce((n,x)=>n+x.count,0);
    res.json({success:true,data:logs,pagination:{total,page,limit,pages:Math.ceil(total/limit)},stats:{
      totalLogs:total,clinicalCount:totals.Clinical||0,queueCount:totals.Queue||0,prcsCount:totals.PRCS||0,leaveCount:totals.Leave||0,adminCount:totals.Administrative||0,
    }});
  } catch(error){next(error);}
};
