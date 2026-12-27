package dev.gamehub.user.invitation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface InvitationRepository extends Repository<Invitation, UUID> {

    void save(Invitation invitation);

    @Query("""
            select invitation from Invitation invitation
            where invitation.claimedAt is null and invitation.expiresAt > :now
            order by invitation.createdAt desc""")
    List<Invitation> findOpen(Instant now);

    @Query("""
            select count(invitation) > 0 from Invitation invitation
            where invitation.codeHash = :codeHash and invitation.claimedAt is null and invitation.expiresAt > :now""")
    boolean isOpen(String codeHash, Instant now);

    @Query("select invitation.role from Invitation invitation where invitation.codeHash = :codeHash")
    InvitedRole getRole(String codeHash);

    /** Of several requests at the same time, only one gets a 1. */
    @Modifying
    @Query("""
            update Invitation invitation set invitation.claimedAt = :now
            where invitation.codeHash = :codeHash and invitation.claimedAt is null and invitation.expiresAt > :now""")
    int claim(String codeHash, Instant now);

    @Modifying
    @Query("update Invitation invitation set invitation.claimedAt = null where invitation.codeHash = :codeHash")
    void release(String codeHash);

    @Modifying
    @Query("delete from Invitation invitation where invitation.codeHash = :codeHash")
    void deleteUsed(String codeHash);

    /** Returns 0 if there was nothing left to revoke. */
    @Modifying
    @Query("""
            delete from Invitation invitation
            where invitation.id = :id and invitation.claimedAt is null and invitation.expiresAt > :now""")
    int deleteOpen(UUID id, Instant now);

    @Modifying
    @Query("delete from Invitation invitation where invitation.expiresAt <= :now")
    void deleteExpired(Instant now);
}
