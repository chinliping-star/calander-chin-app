import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Meetup, MeetupDocument } from '../meetups/schemas/meetup.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { CloudinaryService } from '../../common/cloudinary/cloudinary.service';
import { effectivePremium } from '../../common/feature-flags';
import { CoinsService } from '../coins/coins.service';

/**
 * Latest meetup date (YYYY-MM-DD) that has started somewhere on Earth.
 * shortcut: uses UTC+14 so a meetup counts from its day in any timezone; pass the viewer's tz if exact cut-off ever matters.
 */
function lastStartedDate(): string {
  return new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10);
}

/** Album row: meetup fields + whether the current viewer archived it. */
export type AlbumMeetup = Record<string, unknown> & { archived: boolean };

@Injectable()
export class MemoryService {
  constructor(
    @InjectModel(Meetup.name) private readonly meetupModel: Model<MeetupDocument>,
    @InjectModel(User.name)   private readonly userModel: Model<UserDocument>,
    private readonly cloudinaryService: CloudinaryService,
    private readonly coinsSvc: CoinsService,
  ) {}

  private async resolveUser(clerkId: string): Promise<UserDocument> {
    const user = await this.userModel.findOne({ clerk_id: clerkId }).exec();
    if (!user) throw new NotFoundException('User profile not found');
    return user;
  }

  /** Any invited participant (proposer / owner / participants) may add photos. */
  private assertParticipant(meetup: MeetupDocument, userObjId: Types.ObjectId): void {
    const isParticipant =
      meetup.proposer_id.toString() === userObjId.toString() ||
      meetup.owner_id.toString() === userObjId.toString() ||
      meetup.participants.some(p => p.toString() === userObjId.toString());
    if (!isParticipant) {
      throw new ForbiddenException('You were not part of this meetup');
    }
  }

  /** Creator always may upload; others depend on memory_upload_mode. */
  private assertCanUpload(meetup: MeetupDocument, userObjId: Types.ObjectId): void {
    if (meetup.proposer_id.toString() === userObjId.toString()) return;
    if ((meetup.memory_upload_mode ?? 'everyone') === 'everyone') return;
    const allowed = (meetup.memory_uploaders ?? []).some(u => u.toString() === userObjId.toString());
    if (!allowed) {
      throw new ForbiddenException('The meetup creator has not allowed you to add photos');
    }
  }

  private populated(meetupId: string): Promise<MeetupDocument> {
    return this.meetupModel
      .findById(meetupId)
      .populate('proposer_id', 'username display_name avatar_url')
      .populate('owner_id', 'username display_name avatar_url')
      .populate('participants', 'username display_name avatar_url')
      .populate('memory_photos.added_by', 'username display_name avatar_url')
      .exec() as Promise<MeetupDocument>;
  }

  async uploadPhoto(
    clerkId: string,
    meetupId: string,
    file: Express.Multer.File,
  ): Promise<MeetupDocument> {
    const user = await this.resolveUser(clerkId);

    if (!effectivePremium(user.is_premium)) {
      throw new ForbiddenException('Memory photos require a premium account');
    }

    const meetup = await this.meetupModel.findById(meetupId).exec();
    if (!meetup) throw new NotFoundException('Meetup not found');

    const userObjId = user._id as Types.ObjectId;
    this.assertParticipant(meetup, userObjId);
    this.assertCanUpload(meetup, userObjId);

    if (meetup.status !== 'accepted') {
      throw new ForbiddenException('Can only add photos to accepted meetups');
    }
    if (meetup.date > lastStartedDate()) {
      throw new ForbiddenException('Photos can be added once the meetup day arrives');
    }
    if (meetup.participants.length < 2) {
      throw new ForbiddenException('Memories are only for meetups with friends');
    }

    // Each participant may add up to 5 photos to a memory.
    const myPhotoCount = (meetup.memory_photos as unknown as Array<{ added_by: Types.ObjectId }>)
      .filter(p => p.added_by?.toString() === userObjId.toString())
      .length;
    if (myPhotoCount >= 5) {
      throw new ForbiddenException('You can add at most 5 photos to this memory');
    }

    const result = await this.cloudinaryService.uploadFile(file, 'helloxxx/memories') as { secure_url: string };
    meetup.memory_photos.push({
      url: result.secure_url,
      added_by: userObjId,
      added_at: new Date(),
    });
    await meetup.save();

    void this.coinsSvc.award(userObjId, 'memory_photo', result.secure_url);

    return this.populated(meetupId);
  }

  /** A photo may be removed by whoever added it, or by the meetup owner. */
  async deletePhoto(
    clerkId: string,
    meetupId: string,
    photoId: string,
  ): Promise<MeetupDocument> {
    const user = await this.resolveUser(clerkId);
    const meetup = await this.meetupModel.findById(meetupId).exec();
    if (!meetup) throw new NotFoundException('Meetup not found');

    const userObjId = user._id as Types.ObjectId;
    const photo = (meetup.memory_photos as unknown as Array<{ _id: Types.ObjectId; url: string; added_by: Types.ObjectId }>)
      .find(p => p._id.toString() === photoId);
    if (!photo) throw new NotFoundException('Photo not found');

    const canDelete =
      photo.added_by.toString() === userObjId.toString() ||
      meetup.owner_id.toString() === userObjId.toString();
    if (!canDelete) throw new ForbiddenException('Cannot remove this photo');

    // Remove from Cloudinary
    const parts = photo.url.split('/');
    const fileWithExt = parts[parts.length - 1];
    const folder = parts[parts.length - 2];
    const publicId = `${folder}/${fileWithExt.split('.')[0]}`;
    await this.cloudinaryService.deleteFile(publicId).catch(() => null);

    meetup.memory_photos = (meetup.memory_photos as unknown as Array<{ _id: Types.ObjectId }>)
      .filter(p => p._id.toString() !== photoId) as unknown as typeof meetup.memory_photos;
    await meetup.save();

    return this.populated(meetupId);
  }

  /** Only the meetup creator (proposer) can choose who adds memory photos. */
  async setUploaders(
    clerkId: string,
    meetupId: string,
    mode: 'everyone' | 'selected',
    userIds: string[],
  ): Promise<MeetupDocument> {
    const user = await this.resolveUser(clerkId);
    if (!Types.ObjectId.isValid(meetupId)) throw new NotFoundException('Meetup not found');
    const meetup = await this.meetupModel.findById(meetupId).exec();
    if (!meetup) throw new NotFoundException('Meetup not found');

    const userObjId = user._id as Types.ObjectId;
    if (meetup.proposer_id.toString() !== userObjId.toString()) {
      throw new ForbiddenException('Only the meetup creator can manage memory uploads');
    }

    // Uploaders must be people who were part of the meetup.
    const members = new Set([
      meetup.owner_id.toString(),
      ...meetup.participants.map(p => p.toString()),
    ]);
    const unique = [...new Set(userIds)];
    if (unique.some(id => !members.has(id))) {
      throw new BadRequestException('Uploaders must be meetup participants');
    }

    meetup.memory_upload_mode = mode;
    meetup.memory_uploaders = mode === 'selected' ? unique.map(id => new Types.ObjectId(id)) : [];
    await meetup.save();
    return this.populated(meetupId);
  }

  /** Archive / unarchive a memory for the current user only. */
  async setArchived(clerkId: string, meetupId: string, archived: boolean): Promise<{ archived: boolean }> {
    const user = await this.resolveUser(clerkId);
    if (!Types.ObjectId.isValid(meetupId)) throw new NotFoundException('Meetup not found');
    const meetup = await this.meetupModel.findById(meetupId).exec();
    if (!meetup) throw new NotFoundException('Meetup not found');

    const userObjId = user._id as Types.ObjectId;
    this.assertParticipant(meetup, userObjId);

    await this.meetupModel.updateOne(
      { _id: meetup._id },
      archived
        ? { $addToSet: { memory_archived_by: userObjId } }
        : { $pull: { memory_archived_by: userObjId } },
    ).exec();
    return { archived };
  }

  async getAlbum(clerkId: string): Promise<AlbumMeetup[]> {
    const user = await this.resolveUser(clerkId);
    const userObjId = user._id as Types.ObjectId;

    const meetups = await this.meetupModel
      .find({
        $or: [
          { proposer_id: userObjId },
          { owner_id: userObjId },
          { participants: userObjId },
        ],
        status: 'accepted',
        // A memory only exists once the meetup has happened.
        date: { $lte: lastStartedDate() },
        // ...and only for meetups with friends: solo events (no one invited) are skipped.
        'participants.1': { $exists: true },
      })
      .populate('proposer_id', 'username display_name avatar_url')
      .populate('owner_id',    'username display_name avatar_url')
      .populate('participants', 'username display_name avatar_url')
      .populate('memory_photos.added_by', 'username display_name avatar_url')
      .select('+memory_archived_by')
      .sort({ date: -1 })
      .lean()
      .exec();

    // Replace the archived-by list with a yes/no for this viewer only,
    // so nobody learns who else archived a memory.
    const me = userObjId.toString();
    return meetups.map(({ memory_archived_by, ...m }) => ({
      ...(m as Record<string, unknown>),
      archived: (memory_archived_by ?? []).some(id => id.toString() === me),
    }));
  }
}
