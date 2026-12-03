import { IsString, IsNotEmpty, MaxLength, MinLength, IsOptional, IsMongoId } from 'class-validator';

export class PostShoutDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(150)
  body: string;

  /** Post on this user's profile wall instead of broadcasting. */
  @IsOptional()
  @IsMongoId()
  wall_owner_id?: string;
}
