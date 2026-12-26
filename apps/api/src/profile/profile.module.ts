import {
  Body,
  Controller,
  Get,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  Param,
  ParseUUIDPipe,
  Post,
  RequestMethod,
  Res,
  UseGuards,
} from '@nestjs/common';
import express, { type Response } from 'express';
import { AccessGuard, CurrentAuth } from '../auth/access.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import type { AccessTokenClaims } from '../auth/auth.service.js';
import { PhotosService } from './photos.service.js';

@Controller()
@UseGuards(AccessGuard)
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  /** Ma photo (octets bruts : image/jpeg ou image/png). */
  @Post('me/photo')
  set(@CurrentAuth() auth: AccessTokenClaims, @Body() body: unknown) {
    return this.photos.set({ type: 'user', id: auth.sub, deviceId: auth.did }, body);
  }

  @Get('users/:userId/photo')
  async get(@CurrentAuth() auth: AccessTokenClaims, @Param('userId', ParseUUIDPipe) userId: string, @Res() res: Response) {
    const p = await this.photos.get(auth.sub, userId);
    // « private » : seul l'appareil du membre garde la photo, jamais un cache partagé
    res.set({ 'Content-Type': p.content_type, 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff', ETag: `"${p.sha256}"` });
    res.send(p.bytes);
  }
}

/** Photo de profil des membres (spec/photos.md). */
@Module({ imports: [AuthModule], controllers: [PhotosController], providers: [PhotosService], exports: [PhotosService] })
export class ProfileModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(express.raw({ type: ['image/jpeg', 'image/png'], limit: '600kb' }))
      .forRoutes({ path: 'me/photo', method: RequestMethod.POST });
  }
}
