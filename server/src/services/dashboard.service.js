const Lead = require('../models/Lead')
const Property = require('../models/Property')
const SiteVisit = require('../models/SiteVisit')
const FollowUp = require('../models/FollowUp')

async function upcomingSiteVisitCount(now) {
  const [result] = await SiteVisit.aggregate([
    { $match: { bookingStatus: { $in: ['Requested', 'Confirmed', 'Rescheduled'] } } },
    {
      $addFields: {
        computedScheduledAt: {
          $dateFromString: {
            dateString: {
              $concat: [
                { $dateToString: { format: '%Y-%m-%d', date: '$visitDate', timezone: 'UTC' } },
                'T', '$visitTime', ':00',
              ],
            },
            format: '%Y-%m-%dT%H:%M:%S',
            timezone: '$timeZone',
          },
        },
      },
    },
    { $match: { computedScheduledAt: { $gte: now } } },
    { $count: 'count' },
  ])
  return result?.count || 0
}

async function getStats() {
  const now = new Date()
  const [
    totalLeads,
    newLeads,
    qualifiedLeads,
    convertedLeads,
    totalProperties,
    availableProperties,
    upcomingSiteVisits,
    pendingFollowUps,
    completedFollowUps,
  ] = await Promise.all([
    Lead.countDocuments(),
    Lead.countDocuments({ status: 'New' }),
    Lead.countDocuments({ status: 'Qualified' }),
    Lead.countDocuments({ status: 'Converted' }),
    Property.countDocuments(),
    Property.countDocuments({ availability: 'Available' }),
    upcomingSiteVisitCount(now),
    FollowUp.countDocuments({ status: 'Pending' }),
    FollowUp.countDocuments({ status: 'Completed' }),
  ])

  return {
    totalLeads,
    newLeads,
    qualifiedLeads,
    convertedLeads,
    totalProperties,
    availableProperties,
    upcomingSiteVisits,
    pendingFollowUps,
    completedFollowUps,
  }
}

module.exports = { getStats }
