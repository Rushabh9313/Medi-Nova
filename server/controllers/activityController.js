const ActivityLog = require('../models/ActivityLog');

exports.getActivityStream = async (req, res) => {
  try {
    const { category, role, action, search, limit = 50, page = 1 } = req.query;

    const filter = {};

    if (category && category !== 'All') {
      filter.category = category;
    }

    if (role && role !== 'All') {
      filter.userRole = role;
    }

    if (action && action !== 'All') {
      filter.action = action;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { userName: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
        { action: { $regex: q, $options: 'i' } },
      ];
    }

    const pageSize = Math.min(parseInt(limit, 10) || 50, 100);
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * pageSize;

    const [logs, total, clinicalCount, queueCount, prcsCount, leaveCount, adminCount] =
      await Promise.all([
        ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize),
        ActivityLog.countDocuments(filter),
        ActivityLog.countDocuments({ category: 'Clinical' }),
        ActivityLog.countDocuments({ category: 'Queue' }),
        ActivityLog.countDocuments({ category: 'PRCS' }),
        ActivityLog.countDocuments({ category: 'Leave' }),
        ActivityLog.countDocuments({ category: 'Administrative' }),
      ]);

    res.json({
      success: true,
      data: logs,
      pagination: {
        total,
        page: parseInt(page, 10) || 1,
        pageSize,
        pages: Math.ceil(total / pageSize),
      },
      stats: {
        totalLogs: total,
        clinicalCount,
        queueCount,
        prcsCount,
        leaveCount,
        adminCount,
      },
    });
  } catch (error) {
    console.error('Error fetching activity stream:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve activity log stream: ' + error.message,
    });
  }
};
