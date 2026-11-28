const mongoose = require('mongoose');
const { COMPLAINT_STATUSES, PRIORITIES } = require('../config/constants');

const imageSubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    filename: { type: String, default: '' },
    stage: {
      type: String,
      enum: ['issue', 'before', 'progress', 'after', 'feedback'],
      default: 'issue'
    },
    caption: { type: String, default: '' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const timelineEntrySchema = new mongoose.Schema(
  {
    previousStatus: {
      type: String,
      default: null
    },
    newStatus: {
      type: String,
      enum: COMPLAINT_STATUSES,
      required: true
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    changedByName: {
      type: String,
      default: 'System'
    },
    changedByRole: {
      type: String,
      default: 'system'
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    remarks: {
      type: String,
      trim: true,
      default: ''
    }
  },
  { _id: true }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Complaint title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [160, 'Title cannot exceed 160 characters']
    },
    description: {
      type: String,
      required: [true, 'Complaint description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [3000, 'Description cannot exceed 3000 characters']
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      index: true
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      index: true
    },
    priority: {
      type: String,
      enum: PRIORITIES,
      default: 'Medium',
      index: true
    },
    citizenSuggestedPriority: {
      type: String,
      enum: PRIORITIES,
      default: 'Medium'
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: 'Submitted',
      index: true
    },
    citizen: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    assignedWorker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    workerAcceptanceStatus: {
      type: String,
      enum: ['Pending', 'Accepted', 'Rejected', 'N/A'],
      default: 'N/A'
    },
    images: [imageSubSchema],
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: [true, 'Location coordinates are required'],
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be [longitude, latitude] within valid bounds'
        }
      },
      lat: {
        type: Number,
        required: [true, 'Latitude is required']
      },
      lng: {
        type: Number,
        required: [true, 'Longitude is required']
      },
      address: {
        type: String,
        required: [true, 'Location address is required'],
        trim: true
      },
      landmark: {
        type: String,
        trim: true,
        default: ''
      },
      ward: {
        type: String,
        trim: true,
        default: ''
      }
    },
    deadline: {
      type: Date,
      required: true,
      index: true
    },
    isOverdue: {
      type: Boolean,
      default: false,
      index: true
    },
    escalationLevel: {
      type: Number,
      default: 0,
      min: 0
    },
    lastEscalatedAt: {
      type: Date,
      default: null
    },
    timeline: [timelineEntrySchema],
    resolutionImages: [imageSubSchema],
    internalRemarks: [
      {
        remark: { type: String, required: true, trim: true },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        addedByName: { type: String, default: '' },
        addedByRole: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    supporters: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    supportCount: {
      type: Number,
      default: 0
    },
    feedback: {
      rating: {
        type: Number,
        min: 1,
        max: 5
      },
      comment: {
        type: String,
        trim: true,
        maxlength: 1500
      },
      images: [imageSubSchema],
      submittedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      submittedAt: {
        type: Date
      }
    },
    resolvedAt: {
      type: Date,
      default: null
    },
    closedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

complaintSchema.index({ location: '2dsphere' });
complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ status: 1, deadline: 1 });
complaintSchema.index({ title: 'text', description: 'text', 'location.address': 'text' });

module.exports = mongoose.model('Complaint', complaintSchema);
